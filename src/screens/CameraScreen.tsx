import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import type { CameraType, FlashMode } from 'expo-camera';

import { colors, radii, space } from '../theme/tokens';
import { Txt } from '../components/Txt';
import { Pill, Sheet, Toast, Button } from '../components/Controls';
import { ProSheet } from '../components/ProSheet';
import { PoseBar, PoseBarIdle } from '../components/PoseBar';
import { PoseFigure } from '../poses/PoseFigure';
import { POSE_COUNT, getPose } from '../poses/library';
import { FRAMING_LABEL } from '../poses/types';
import {
  FlashIcon,
  FlashOffIcon,
  FlipIcon,
  DotsIcon,
  ChevronDown,
  IconArrow,
  CheckIcon,
  SparkIcon,
  StackIcon,
  GridIcon,
  SlidersIcon,
  PoseIcon,
} from '../components/Icons';
import { CameraStage, type CameraStageHandle } from '../camera/CameraStage';
import { Grid, FrameGuide, SubjectBrackets, LevelLine, CropMarks } from '../camera/Viewfinder';
import { useLevel } from '../camera/useLevel';
import { analyzeFrame } from '../vision/analysis';
import { proposeFrame } from '../vision/framing';
import { computeGuidance, formatZoom } from '../vision/guidance';
import type { CameraVerdict } from '../camera/permissions';
import { formatDistance } from '../vision/optics';
import { SubjectTracker } from '../vision/tracker';
import { cloudScan, CloudScanError } from '../vision/cloud';
import { ASPECTS, clamp01, type AspectId, type Rect, type TargetFrame } from '../vision/types';
import { encodeJpeg, bytesToBase64 } from '../develop/io';
import { savePhotoBytes, newId } from '../lib/storage';
import { useApp } from '../state/store';
import { useNav } from '../nav/nav';
import { brand } from '../brand';

const ASPECT_OPTIONS: AspectId[] = ['3:4', '4:5', '1:1', '9:16'];
import { ZOOM_PRESETS, nearestPreset } from '../camera/zoom';

type SheetKind = 'none' | 'ratio' | 'menu' | 'pose';

/**
 * The camera screen unmounts whenever you open Develop, the library or the pose
 * library, which used to throw away the frame you had just scanned. Keeping the
 * last target here means coming back costs nothing — important when scans are
 * metered.
 */
let sessionTarget: TargetFrame | null = null;
let sessionTracked: Rect | null = null;
/** the ratio the surviving scan was composed for — restoring the frame without it
 *  would draw the walk-back frame at the wrong shape */
let sessionAspect: AspectId | null = null;

/** largest rect of `aspect` that fits in w×h, centred */
function cropRect(w: number, h: number, aspect: number) {
  if (!w || !h) return { x: 0, y: 0, w: 0, h: 0 };
  let cw = w;
  let ch = w / aspect;
  if (ch > h) {
    ch = h;
    cw = h * aspect;
  }
  return { x: (w - cw) / 2, y: (h - ch) / 2, w: cw, h: ch };
}

export function CameraScreen() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { settings, updateSettings, takeScan, refundScan, scansLeft, pro, addPhoto, activePoseId, setActivePose } = useApp();
  const nav = useNav();
  /** the camera screen stays mounted underneath Develop/Library — release the hardware */
  const active = nav.route.name === 'camera';
  const { roll } = useLevel(active);

  const stageRef = useRef<CameraStageHandle | null>(null);
  const trackerRef = useRef(new SubjectTracker());

  const [aspect, setAspect] = useState<AspectId>(() => sessionAspect ?? '3:4');
  const [facing, setFacing] = useState<CameraType>('back');
  const [flash, setFlash] = useState<FlashMode>('off');
  const [torch, setTorch] = useState(false);
  const [zoomPreset, setZoomPreset] = useState(1);
  const [target, setTarget] = useState<TargetFrame | null>(() => sessionTarget);
  const [tracked, setTracked] = useState<Rect | null>(() => sessionTracked);
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<SheetKind>('none');
  const [proSheet, setProSheet] = useState<{ open: boolean; reason?: string }>({ open: false });
  const [toast, setToast] = useState<string | null>(null);
  const [isDemo, setIsDemo] = useState(false);
  /** why there is no camera, so the viewfinder can say something actionable */
  const [cameraBlock, setCameraBlock] = useState<CameraVerdict | null>(null);
  const [demoView, setDemoView] = useState({ panX: 0, panY: 0, zoom: 1 });
  /** tap-to-focus feedback: where the user asked, in viewfinder space */
  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number } | null>(null);
  const focusClear = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setDemoView((v) => (v.zoom === zoomPreset ? v : { ...v, zoom: zoomPreset }));
  }, [zoomPreset]);
  const [drawing, setDrawing] = useState(false);
  const [draft, setDraft] = useState<Rect | null>(null);
  const [lastReady, setLastReady] = useState(false);
  const [poseStep, setPoseStep] = useState(0);

  // keep the session copy in step, and re-seed the tracker so the frame is live again
  useEffect(() => {
    sessionTarget = target;
    sessionTracked = tracked;
    if (target) sessionAspect = target.aspect ?? null;
    else sessionAspect = null;
  }, [target, tracked]);

  useEffect(() => {
    if (sessionTarget) trackerRef.current.observe(sessionTarget.subject, sessionTarget.confidence, Date.now());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activePose = useMemo(() => getPose(activePoseId), [activePoseId]);
  useEffect(() => {
    setPoseStep(0);
  }, [activePoseId]);

  const aspectNum = ASPECTS[aspect];
  const crop = useMemo(() => cropRect(width, height, aspectNum), [width, height, aspectNum]);

  const viewportW = crop.w || width;
  const viewportH = crop.h || height;

  /* ------------------------------------------------------------ gestures */

  const gesture = useRef<{
    mode: 'draw' | 'move' | 'resize' | 'pan';
    startX: number;
    startY: number;
    base: Rect | null;
    corner: number;
    /** did the finger travel? distinguishes a tap (focus) from a drag (frame) */
    moved: boolean;
  }>({
    mode: 'draw',
    startX: 0,
    startY: 0,
    base: null,
    corner: 0,
    moved: false,
  }).current;

  const toNorm = (pageX: number, pageY: number) => ({
    x: clamp01((pageX - crop.x) / viewportW),
    y: clamp01((pageY - crop.y) / viewportH),
  });

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (e) => {
          const { pageX, pageY } = e.nativeEvent;
          gesture.moved = false;
          if (isDemo) {
            gesture.mode = 'pan';
            gesture.startX = pageX;
            gesture.startY = pageY;
            gesture.base = null;
            return;
          }
          const p = toNorm(pageX, pageY);
          const frame = target?.frame;
          if (frame && !drawing) {
            const near = (ax: number, ay: number) => Math.hypot(ax - p.x, ay - p.y) < 0.09;
            const corners = [
              [frame.x, frame.y],
              [frame.x + frame.w, frame.y],
              [frame.x, frame.y + frame.h],
              [frame.x + frame.w, frame.y + frame.h],
            ];
            const hit = corners.findIndex(([cx, cy]) => near(cx, cy));
            if (hit >= 0) {
              gesture.mode = 'resize';
              gesture.corner = hit;
              gesture.base = frame;
              gesture.startX = p.x;
              gesture.startY = p.y;
              return;
            }
            if (p.x > frame.x && p.x < frame.x + frame.w && p.y > frame.y && p.y < frame.y + frame.h) {
              gesture.mode = 'move';
              gesture.base = frame;
              gesture.startX = p.x;
              gesture.startY = p.y;
              return;
            }
          }
          gesture.mode = 'draw';
          gesture.startX = p.x;
          gesture.startY = p.y;
          gesture.base = null;
        },
        onPanResponderMove: (e) => {
          const { pageX, pageY } = e.nativeEvent;
          gesture.moved = true;
          if (gesture.mode === 'pan') {
            const dx = (pageX - gesture.startX) / Math.max(120, viewportW);
            const dy = (pageY - gesture.startY) / Math.max(120, viewportH);
            setDemoView((v) => ({
              ...v,
              panX: Math.max(-1, Math.min(1, v.panX + dx * 2.2)),
              panY: Math.max(-1, Math.min(1, v.panY + dy * 2.2)),
            }));
            gesture.startX = pageX;
            gesture.startY = pageY;
            return;
          }
          const p = toNorm(pageX, pageY);
          if (gesture.mode === 'draw') {
            const r: Rect = {
              x: Math.min(gesture.startX, p.x),
              y: Math.min(gesture.startY, p.y),
              w: Math.abs(p.x - gesture.startX),
              h: Math.abs(p.y - gesture.startY),
            };
            setDraft(r);
            return;
          }
          if (gesture.mode === 'move' && gesture.base) {
            const dx = p.x - gesture.startX;
            const dy = p.y - gesture.startY;
            const nx = Math.max(0, Math.min(1 - gesture.base.w, gesture.base.x + dx));
            const ny = Math.max(0, Math.min(1 - gesture.base.h, gesture.base.y + dy));
            setTarget((t) => (t ? { ...t, frame: { ...t.frame, x: nx, y: ny } } : t));
            gesture.startX = p.x;
            gesture.startY = p.y;
            gesture.base = { ...gesture.base, x: nx, y: ny };
            return;
          }
          if (gesture.mode === 'resize' && gesture.base) {
            const base = gesture.base;
            const anchorX = gesture.corner === 0 || gesture.corner === 2 ? base.x + base.w : base.x;
            const anchorY = gesture.corner < 2 ? base.y + base.h : base.y;
            const w = Math.max(0.14, Math.abs(p.x - anchorX));
            const h = Math.max(0.14, Math.abs(p.y - anchorY));
            const x = Math.min(anchorX, p.x);
            const y = Math.min(anchorY, p.y);
            setTarget((t) => (t ? { ...t, frame: { x, y, w, h } } : t));
          }
        },
        onPanResponderRelease: (e) => {
          // a tap (no travel) asks the camera to focus where you touched
          if (!gesture.moved) {
            const p = toNorm(e.nativeEvent.pageX, e.nativeEvent.pageY);
            setFocusPoint(p);
            stageRef.current?.focus();
            if (focusClear.current) clearTimeout(focusClear.current);
            focusClear.current = setTimeout(() => setFocusPoint(null), 1400);
            bump(Haptics.ImpactFeedbackStyle.Light);
            return;
          }
          if (gesture.mode === 'draw') {
            setDraft((d) => {
              if (d && d.w > 0.12 && d.h > 0.12) {
                const subject = { x: d.x + d.w * 0.2, y: d.y + d.h * 0.2, w: d.w * 0.6, h: d.h * 0.6 };
                setTarget({
                  frame: d,
                  subject,
                  zoom: 1,
                  score: 0.7,
                  confidence: 0.9,
                  source: 'on-device',
                  idea: 'Your frame',
                });
                setTracked(subject);
                trackerRef.current.reset();
                trackerRef.current.observe(subject, 0.8, Date.now());
                setDrawing(false);
              }
              return null;
            });
          }
          gesture.base = null;
        },
      }),
    [crop.x, crop.y, viewportW, viewportH, target, drawing, isDemo],
  );

  /* -------------------------------------------------------------- scanning */

  const bump = useCallback(
    (style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Light) => {
      if (!settings.haptics || Platform.OS === 'web') return;
      void Haptics.impactAsync(style).catch(() => undefined);
    },
    [settings.haptics],
  );

  const runScan = useCallback(async () => {
    if (scanning) return;
    if (!takeScan()) {
      setProSheet({ open: true, reason: 'You have used today’s free scans' });
      return;
    }
    bump(Haptics.ImpactFeedbackStyle.Medium);
    setScanning(true);
    setTarget(null);
    setTracked(null);
    setDraft(null);
    trackerRef.current.reset();
    try {
      const snap = await stageRef.current?.snapshot();
      if (!snap) throw new Error('no-frame');

      let proposal: TargetFrame | null = null;
      if (settings.scanEngine === 'cloud' && settings.cloudEndpoint) {
        try {
          const b64 = bytesToBase64(encodeJpeg(snap, 0.72));
          proposal = await cloudScan(b64, {
            aspect,
            viewportAspect: aspectNum,
            config: { endpoint: settings.cloudEndpoint, key: settings.cloudKey },
          });
        } catch (err) {
          const message =
            err instanceof CloudScanError && err.kind === 'region'
              ? 'Cloud scan is not available here — coaching on-device'
              : 'Cloud scan unavailable — coaching on-device';
          setToast(message);
        }
      }

      if (!proposal) {
        const analysis = analyzeFrame(snap);
        proposal = proposeFrame(analysis, { aspect, viewportAspect: aspectNum });
        trackerRef.current.observe(analysis.subject, analysis.confidence, Date.now());
      } else {
        trackerRef.current.observe(proposal.subject, proposal.confidence, Date.now());
      }

      setTarget(proposal);
      setTracked(trackerRef.current.get(Date.now()).box);
      const nearest = nearestPreset(proposal.zoom);
      if (nearest > 1) setZoomPreset(nearest);
      bump(Haptics.ImpactFeedbackStyle.Soft ?? Haptics.ImpactFeedbackStyle.Light);
    } catch {
      // nothing was produced, so the free scan goes back
      refundScan();
      setToast('Could not read the scene — try again');
    } finally {
      setScanning(false);
    }
  }, [scanning, takeScan, refundScan, bump, settings.scanEngine, settings.cloudEndpoint, settings.cloudKey, aspect, aspectNum]);

  /* ------------------------------------------------- live tracking / coach */

  useEffect(() => {
    if (!target || !active) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    /** self-scheduling so a slow snapshot can never queue a backlog of them */
    const tick = async () => {
      if (stopped) return;
      const snap = await stageRef.current?.snapshot();
      // the await can outlive the screen: re-check before re-arming, or the loop
      // keeps waking up forever after you leave the camera
      if (stopped) return;
      if (!snap) {
        timer = setTimeout(tick, 600);
        return;
      }
      const analysis = analyzeFrame(snap);
      trackerRef.current.observe(analysis.subject, Math.max(0.15, analysis.confidence), Date.now());
      setTracked(trackerRef.current.get(Date.now()).box);
      timer = setTimeout(tick, isDemo ? 400 : 900);
    };
    timer = setTimeout(tick, 120);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [target, isDemo, active]);

  const guidance = useMemo(
    () =>
      computeGuidance({
        target,
        tracked,
        roll,
        zoom: zoomPreset,
        targetZoom: target?.zoom ?? 1,
        targetAspect: aspect,
        scanning,
      }),
    [target, tracked, roll, zoomPreset, aspect, scanning],
  );

  useEffect(() => {
    if (guidance.kind === 'ready' && !lastReady) {
      bump(Haptics.ImpactFeedbackStyle.Heavy);
      setLastReady(true);
    } else if (guidance.kind !== 'ready' && lastReady) {
      setLastReady(false);
    }
  }, [guidance.kind, lastReady, bump]);

  /* ---------------------------------------------------------------- shoot */

  const shutterFlash = useRef(new Animated.Value(0)).current;

  const shoot = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    bump(Haptics.ImpactFeedbackStyle.Medium);
    Animated.sequence([
      Animated.timing(shutterFlash, { toValue: 1, duration: 60, useNativeDriver: true }),
      Animated.timing(shutterFlash, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start();
    try {
      const shot = await stageRef.current?.capture();
      if (!shot) {
        setToast('Could not take that photo');
        return;
      }
      const id = newId();
      const uri = await savePhotoBytes(id, shot.bytes);
      const entry = addPhoto({
        id,
        uri,
        width: shot.width,
        height: shot.height,
        aspect,
        zoom: zoomPreset,
        specLine: `${aspect} · ${formatZoom(zoomPreset)} · ${new Date().getFullYear()}`,
      });
      setTarget(null);
      setTracked(null);
      trackerRef.current.reset();
      nav.push({ name: 'develop', photoId: entry.id });
    } finally {
      setBusy(false);
    }
  }, [busy, bump, aspect, zoomPreset, nav, shutterFlash, addPhoto]);

  /* --------------------------------------------------------------- render */

  const ready = guidance.kind === 'ready';
  const overlayFrame = target?.frame ?? (draft ?? null);

  const staticGuides = useMemo(
    () => (
      <>
        <Grid width={viewportW} height={viewportH} visible={settings.showGrid} />
        <SubjectBrackets width={viewportW} height={viewportH} box={target ? tracked : null} />
        <FrameGuide
          width={viewportW}
          height={viewportH}
          frame={overlayFrame}
          state={ready ? 'ready' : target ? 'guided' : drawing ? 'drawing' : 'idle'}
          showHandles={!!target && !ready}
        />
        {activePose ? (
          <PoseFigure pose={activePose} width={viewportW} height={viewportH} color={colors.yellow} ghost opacity={0.66} />
        ) : null}
      </>
    ),
    [viewportW, viewportH, settings.showGrid, target, tracked, overlayFrame, ready, drawing, activePose],
  );

  const zoomPercent = Math.min(1, Math.max(0, (zoomPreset - 1) / 8));

  return (
    <View style={styles.root}>
      {active ? (
        <CameraStage
          ref={stageRef}
          facing={facing}
          flash={flash}
          torch={torch}
          zoom={zoomPercent}
          demo={isDemo}
          demoView={demoView}
          viewportAspect={aspectNum}
          onCameraBlocked={setCameraBlock}
          onDemoFallback={(reason) => {
            setIsDemo(true);
            setToast(reason);
          }}
          onReady={() => {
            // only a real camera clears the block; a demo image firing ready would
            // hide the very banner that explains it
            setCameraBlock((v) => (v && v.block !== 'ok' ? v : v));
            setIsDemo(false);
          }}
        />
      ) : null}

      {/* darken everything outside the capture area */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: Math.max(0, crop.y), backgroundColor: 'rgba(0,0,0,0.62)' }} />
        <View style={{ position: 'absolute', left: 0, right: 0, top: crop.y + crop.h, bottom: 0, backgroundColor: 'rgba(0,0,0,0.62)' }} />
        <View style={{ position: 'absolute', left: 0, top: crop.y, width: Math.max(0, crop.x), height: crop.h, backgroundColor: 'rgba(0,0,0,0.62)' }} />
        <View style={{ position: 'absolute', left: crop.x + crop.w, right: 0, top: crop.y, height: crop.h, backgroundColor: 'rgba(0,0,0,0.62)' }} />
      </View>

      {/* guides, mapped into the capture area. Everything except the level line is
          memoised on its own inputs: the accelerometer re-renders this screen 12.5
          times a second, and rebuilding five SVGs per sample is what made cheap
          phones stutter. */}
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: crop.x, top: crop.y, width: viewportW, height: viewportH }}
      >
        {staticGuides}
        <LevelLine width={viewportW} height={viewportH} roll={roll} visible={settings.showLevel && !target} />
      </View>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <CropMarks width={width} height={height} insetTop={crop.y} insetBottom={height - crop.y - crop.h} />
      </View>

      {/* gesture layer */}
      <View
        {...panResponder.panHandlers}
        style={{ position: 'absolute', left: crop.x, top: crop.y, width: viewportW, height: viewportH }}
      />

      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.white, opacity: shutterFlash }]}
      />

      {/* top chrome */}
      <View style={[styles.topBar, { top: insets.top + 8 }]}>
        <Pressable testID="ratio-chip" onPress={() => setSheet('ratio')} style={styles.ratioChip}>
          <View style={styles.ratioGlyph} />
          <Txt variant="micro" color={colors.white} style={{ fontSize: 11 }}>
            {aspect}
          </Txt>
          <ChevronDown size={12} color={colors.white} />
          <Txt variant="micro" color={colors.yellow} style={styles.formatBadge}>
            {pro ? 'MAX' : 'STD'}
          </Txt>
        </Pressable>

        <Txt testID="readout" variant="micro" color="rgba(255,255,255,0.85)">
          {formatZoom(zoomPreset)} · {Math.abs(roll) < 1.2 ? 'LEVEL' : `${roll > 0 ? '+' : ''}${roll.toFixed(1)}°`}
          {guidance.range ? ` · ≈${formatDistance(guidance.range.now)}` : ''}
        </Txt>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ alignItems: 'center' }}>
            <Pressable
              testID="scan-button"
              onPress={runScan}
              style={[styles.scanBtn, scanning && { opacity: 0.6 }]}
              hitSlop={10}
            >
              {scanning ? (
                <ActivityIndicator size="small" color={colors.black} />
              ) : (
                <SparkIcon size={24} color={colors.black} />
              )}
            </Pressable>
            <Txt variant="micro" color={colors.yellow} style={{ fontSize: 8, letterSpacing: 0.8, marginTop: 3 }}>
              SCAN
            </Txt>
          </View>
          <Pressable testID="menu-button" onPress={() => setSheet('menu')} style={styles.menuBtn} hitSlop={8}>
            <DotsIcon size={18} color={colors.white} />
          </Pressable>
        </View>
      </View>

      {/* tap-to-focus reticle */}
      {focusPoint && !isDemo ? (
        <View
          testID="focus-reticle"
          pointerEvents="none"
          style={[
            styles.focusReticle,
            {
              left: focusPoint.x * viewportW - 34,
              top: focusPoint.y * viewportH - 34,
            },
          ]}
        />
      ) : null}

      {/* why there is no camera, and what to do about it */}
      {isDemo && (
        <View testID="camera-blocked-banner" style={[styles.blockedBanner, { top: insets.top + 62 }]}>
          <Txt variant="micro" color={colors.black} style={{ fontWeight: '600' }}>
            {cameraBlock ? cameraBlock.headline : 'Demo scene'}
          </Txt>
          <Txt variant="micro" color="rgba(0,0,0,0.7)" style={{ marginTop: 2 }}>
            {cameraBlock ? cameraBlock.detail : 'Drag to aim · everything else works'}
          </Txt>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
            <Pressable
              testID="camera-retry"
              onPress={() => {
                setCameraBlock(null);
                setIsDemo(false);
                void stageRef.current?.retry();
              }}
              style={styles.blockedBtn}
            >
              <Txt variant="micro" color={colors.black}>
                Try camera
              </Txt>
            </Pressable>
            {cameraBlock?.block === 'embedded' ? (
              <Pressable
                testID="camera-open-tab"
                onPress={() => {
                  const g = globalThis as { open?: (url?: string, target?: string) => void; location?: { href: string } };
                  g.open?.(g.location?.href, '_blank');
                }}
                style={styles.blockedBtn}
              >
                <Txt variant="micro" color={colors.black}>
                  Open in a tab
                </Txt>
              </Pressable>
            ) : null}
          </View>
        </View>
      )}

      {/* bottom chrome */}
      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        {activePose ? (
          <PoseBar
            pose={activePose}
            step={poseStep}
            onOpen={() => setSheet('pose')}
            onNext={() => setPoseStep((i) => (i + 1) % activePose.cues.length)}
          />
        ) : (
          <PoseBarIdle count={POSE_COUNT} onPress={() => nav.push({ name: 'poses' })} />
        )}

        <View testID="guidance" style={styles.guidanceRow}>
          {scanning ? (
            <Txt variant="caption" color={colors.yellow}>
              Reading the scene…
            </Txt>
          ) : guidance.kind === 'ready' ? (
            <View style={styles.readyRow}>
              <CheckIcon size={14} color={colors.yellow} strokeWidth={3} />
              <Txt variant="caption" color={colors.yellow} style={{ marginLeft: 6 }}>
                {guidance.label}
              </Txt>
            </View>
          ) : guidance.kind === 'searching' ? (
            <Txt variant="caption" color={colors.textDim}>
              {guidance.label}
            </Txt>
          ) : (
            <View style={styles.readyRow}>
              {guidance.arrow ? (
                <View style={styles.arrowBubble}>
                  <IconArrow direction={guidance.arrow} size={13} color={colors.black} />
                </View>
              ) : null}
              <Txt variant="caption" color={colors.yellow} style={{ marginLeft: guidance.arrow ? 7 : 0 }}>
                {guidance.label}
              </Txt>
            </View>
          )}
        </View>

        {activePose ? null : target ? (
          <View style={styles.ideaRow}>
            <SparkIcon size={11} color={colors.yellow} />
            <Txt variant="micro" color={colors.textDim} style={{ marginLeft: 6 }}>
              {target.idea}
            </Txt>
            <Pressable onPress={runScan} hitSlop={10} style={{ marginLeft: 10 }}>
              <Txt variant="micro" color={colors.yellow}>
                Re-scan
              </Txt>
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={() => setDrawing(true)} style={styles.drawHint} hitSlop={8}>
            <Txt variant="micro" color={colors.textDim}>
              {drawing ? 'Drag to draw your frame' : 'Drag to draw your own frame'}
            </Txt>
          </Pressable>
        )}

        <View style={styles.zoomRow}>
          {ZOOM_PRESETS.map((z) => {
            const active = z === zoomPreset;
            const suggested = target?.zoom === z;
            return (
              <Pressable
                key={z}
                testID={`zoom-${z}`}
                onPress={() => {
                  setZoomPreset(z);
                  bump();
                }}
                style={[styles.zoomPill, active && styles.zoomPillActive, suggested && !active && styles.zoomSuggested]}
              >
                <Txt variant="micro" color={active ? colors.black : suggested ? colors.yellow : colors.text}>
                  {formatZoom(z)}
                </Txt>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.controlsRow}>
          <Pressable testID="library-button" onPress={() => nav.push({ name: 'library' })} style={styles.sideBtn} hitSlop={8}>
            <StackIcon size={20} color={colors.white} />
            {pro ? null : (
              <Txt variant="micro" color={colors.textDim} style={{ fontSize: 8, marginTop: 3 }}>
                {scansLeft === 999 ? 'PRO' : `${scansLeft} SCANS`}
              </Txt>
            )}
          </Pressable>

          <Pressable
            testID="shutter"
            onPress={shoot}
            disabled={busy}
            style={[styles.shutterOuter, ready && styles.shutterReady]}
          >
            <View style={[styles.shutterInner, ready && styles.shutterInnerReady]} />
          </Pressable>

          <View style={styles.sideCol}>
            {!isDemo && Platform.OS !== 'web' ? (
              <Pressable
                testID="torch-button"
                onPress={() => {
                  setTorch((t) => !t);
                  bump();
                }}
                style={[styles.torchChip, torch && styles.torchChipOn]}
                hitSlop={8}
              >
                <Txt variant="micro" color={torch ? colors.yellow : colors.white} style={{ fontSize: 9, letterSpacing: 0.5 }}>
                  LIGHT
                </Txt>
              </Pressable>
            ) : null}
            <Pressable
              testID="flash-button"
              onPress={() => {
                setFlash((f) => (f === 'off' ? 'auto' : f === 'auto' ? 'on' : 'off'));
                bump();
              }}
              style={styles.sideBtn}
              hitSlop={8}
            >
              {flash === 'off' ? <FlashOffIcon size={19} color={colors.white} /> : <FlashIcon size={19} color={colors.yellow} />}
              <Txt variant="micro" color={flash === 'off' ? colors.textFaint : colors.yellow} style={{ fontSize: 8, marginTop: 2 }}>
                {flash === 'off' ? 'OFF' : flash.toUpperCase()}
              </Txt>
            </Pressable>
            <Pressable
              onPress={() => {
                setFacing((f) => (f === 'back' ? 'front' : 'back'));
                bump();
              }}
              style={[styles.sideBtn, { marginTop: 10 }]}
              hitSlop={8}
            >
              <FlipIcon size={19} color={colors.white} />
            </Pressable>
          </View>
        </View>
      </View>

      {/* ------------------------------------------------------------ sheets */}
      <Sheet visible={sheet === 'ratio'} onClose={() => setSheet('none')} title="Frame ratio">
        <View style={styles.aspectGrid}>
          {ASPECT_OPTIONS.map((a) => {
            const active = a === aspect;
            const ratio = ASPECTS[a];
            const boxW = 44;
            const boxH = boxW / ratio;
            return (
              <Pressable
                key={a}
                onPress={() => {
                  setAspect(a);
                  sessionAspect = null;
                  setTarget(null);
                  setTracked(null);
                  trackerRef.current.reset();
                  setSheet('none');
                }}
                style={[styles.aspectCell, active && { borderColor: colors.yellow }]}
              >
                <View
                  style={{
                    width: boxW,
                    height: Math.min(boxH, 70),
                    borderWidth: 1.5,
                    borderColor: active ? colors.yellow : colors.textDim,
                    borderRadius: 3,
                  }}
                />
                <Txt variant="micro" color={active ? colors.yellow : colors.textDim} style={{ marginTop: 8 }}>
                  {a}
                </Txt>
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: space.l }}>
          <Pill label="Grid" active={settings.showGrid} onPress={() => updateSettings({ showGrid: !settings.showGrid })} icon={<GridIcon size={13} color={settings.showGrid ? colors.black : colors.text} />} />
          <Pill label="Level" active={settings.showLevel} onPress={() => updateSettings({ showLevel: !settings.showLevel })} icon={<SlidersIcon size={13} color={settings.showLevel ? colors.black : colors.text} />} />
          <Pill
            label={isDemo ? 'Use camera' : 'Demo scene'}
            onPress={() => {
              if (isDemo) {
                // flipping the flag alone could never recover: the permission state
                // was latched from the first attempt. Re-ask the platform.
                setCameraBlock(null);
                setIsDemo(false);
                void stageRef.current?.retry();
                return;
              }
              setIsDemo((d) => !d);
              setTarget(null);
              setTracked(null);
            }}
          />
        </View>
      </Sheet>

      <Sheet visible={sheet === 'menu'} onClose={() => setSheet('none')} title="Camera">
        <Pressable
          style={styles.menuRow}
          onPress={() => {
            setDrawing(true);
            setTarget(null);
            setTracked(null);
            trackerRef.current.reset();
            setSheet('none');
          }}
        >
          <View style={styles.menuIcon}>
            <FrameGlyph />
          </View>
          <View style={{ flex: 1 }}>
            <Txt variant="body">Draw your own frame</Txt>
            <Txt variant="caption" color={colors.textDim}>
              Mark the shot you want; the coach walks you into it
            </Txt>
          </View>
        </Pressable>
        <Pressable
          testID="menu-poses"
          style={styles.menuRow}
          onPress={() => {
            setSheet('none');
            nav.push({ name: 'poses' });
          }}
        >
          <View style={styles.menuIcon}>
            <PoseIcon size={18} color={colors.text} />
          </View>
          <View style={{ flex: 1 }}>
            <Txt variant="body">Pose library</Txt>
            <Txt variant="caption" color={colors.textDim}>
              {POSE_COUNT} shapes — pick one and the viewfinder shows it
            </Txt>
          </View>
        </Pressable>
        <Pressable
          style={styles.menuRow}
          onPress={() => {
            setSheet('none');
            nav.push({ name: 'library' });
          }}
        >
          <View style={styles.menuIcon}>
            <StackIcon size={18} color={colors.text} />
          </View>
          <View style={{ flex: 1 }}>
            <Txt variant="body">Your contact sheet</Txt>
            <Txt variant="caption" color={colors.textDim}>
              Every frame, re-editable
            </Txt>
          </View>
        </Pressable>
        <Pressable
          testID="menu-settings"
          style={styles.menuRow}
          onPress={() => {
            setSheet('none');
            nav.push({ name: 'settings' });
          }}
        >
          <View style={styles.menuIcon}>
            <SlidersIcon size={18} color={colors.text} />
          </View>
          <View style={{ flex: 1 }}>
            <Txt variant="body">Settings</Txt>
            <Txt variant="caption" color={colors.textDim}>
              Scan engine, haptics, privacy
            </Txt>
          </View>
        </Pressable>
        {!pro && (
          <Pressable
            style={styles.menuRow}
            onPress={() => {
              setSheet('none');
              setProSheet({ open: true, reason: 'Cadre Pro' });
            }}
          >
            <View style={styles.menuIcon}>
              <SparkIcon size={16} />
            </View>
            <View style={{ flex: 1 }}>
              <Txt variant="body">{brand.name} Pro</Txt>
              <Txt variant="caption" color={colors.textDim}>
                Unlimited scans, every look and frame
              </Txt>
            </View>
          </Pressable>
        )}
        <Button label="Close" variant="ghost" onPress={() => setSheet('none')} style={{ marginTop: space.m }} />
      </Sheet>

      <Sheet visible={sheet === 'pose'} onClose={() => setSheet('none')} title={activePose ? FRAMING_LABEL[activePose.framing] : 'Pose'}>
        {activePose ? (
          <View>
            <View style={{ flexDirection: 'row', gap: space.l, alignItems: 'center' }}>
              <View style={styles.posePreview}>
                <PoseFigure pose={activePose} width={74} height={99} color={colors.yellow} showJoints />
              </View>
              <View style={{ flex: 1 }}>
                <Txt variant="label" color={colors.yellow}>
                  {activePose.mood}
                </Txt>
                <Txt variant="title" style={{ fontSize: 20, marginTop: 4 }}>
                  {activePose.short}
                </Txt>
                <Txt variant="caption" color={colors.textDim} style={{ marginTop: 5 }}>
                  {FRAMING_LABEL[activePose.framing]} · facing {activePose.side}
                </Txt>
              </View>
            </View>

            <View style={{ marginTop: space.l }}>
              {activePose.cues.map((cue, i) => {
                const now = i === poseStep;
                return (
                  <Pressable
                    key={cue}
                    testID={`pose-cue-${i}`}
                    onPress={() => setPoseStep(i)}
                    style={[styles.poseCue, now && styles.poseCueActive]}
                  >
                    <Txt variant="micro" color={now ? colors.black : colors.textDim} style={{ fontSize: 9 }}>
                      {i + 1}
                    </Txt>
                    <Txt variant="caption" color={now ? colors.black : colors.text} style={{ flex: 1, marginLeft: 8 }}>
                      {cue}
                    </Txt>
                  </Pressable>
                );
              })}
            </View>

            <View style={{ flexDirection: 'row', gap: space.s, marginTop: space.m }}>
              <Button
                label="Change pose"
                variant="ghost"
                onPress={() => {
                  setSheet('none');
                  nav.push({ name: 'poses' });
                }}
                style={{ flex: 1 }}
              />
              <Button
                label="Remove"
                variant="ghost"
                testID="pose-remove"
                onPress={() => {
                  setActivePose(null);
                  setSheet('none');
                }}
                style={{ flex: 1 }}
              />
            </View>
            <Button label="Back to shooting" onPress={() => setSheet('none')} style={{ marginTop: space.s }} />
          </View>
        ) : null}
      </Sheet>

      <ProSheet visible={proSheet.open} reason={proSheet.reason} onClose={() => setProSheet({ open: false })} />

      <View style={[styles.toastWrap, { bottom: 190 }]} pointerEvents="none">
        <Toast message={toast} />
      </View>
      {toast ? <ToastClear onDone={() => setToast(null)} /> : null}
    </View>
  );
}

function ToastClear({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2600);
    return () => clearTimeout(t);
  }, [onDone]);
  return null;
}

function FrameGlyph() {
  return <View style={{ width: 18, height: 18, borderWidth: 1.6, borderColor: colors.text, borderRadius: 2 }} />;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.black },
  topBar: {
    position: 'absolute',
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ratioChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radii.m,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  ratioGlyph: { width: 13, height: 17, borderWidth: 1.4, borderColor: colors.white, borderRadius: 2 },
  formatBadge: { fontSize: 8, marginLeft: 2 },
  scanBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.yellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusReticle: {
    position: 'absolute',
    width: 68,
    height: 68,
    borderWidth: 1.5,
    borderColor: colors.yellow,
    borderRadius: 6,
  },
  blockedBanner: {
    position: 'absolute',
    left: space.l,
    right: space.l,
    backgroundColor: 'rgba(245,228,0,0.94)',
    borderRadius: radii.m,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  blockedBtn: {
    backgroundColor: 'rgba(0,0,0,0.08)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  demoChip: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: colors.yellow,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18 },
  guidanceRow: { alignItems: 'center', minHeight: 26, justifyContent: 'center' },
  readyRow: { flexDirection: 'row', alignItems: 'center' },
  arrowBubble: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.yellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ideaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 4, marginBottom: 10 },
  drawHint: { alignItems: 'center', marginTop: 6, marginBottom: 10 },
  zoomRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 14 },
  zoomPill: {
    minWidth: 44,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(38,38,40,0.7)',
    alignItems: 'center',
  },
  zoomPillActive: { backgroundColor: colors.yellow },
  zoomSuggested: { borderWidth: 1, borderColor: colors.yellow },
  controlsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  sideBtn: { alignItems: 'center', width: 46 },
  torchChip: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 46,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
    marginBottom: 10,
  },
  torchChipOn: { backgroundColor: 'rgba(245,228,0,0.2)', borderColor: colors.yellow },
  sideCol: { width: 46, alignItems: 'center' },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterReady: { borderColor: colors.yellow },
  shutterInner: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.white },
  shutterInnerReady: { backgroundColor: colors.yellow },
  aspectGrid: { flexDirection: 'row', justifyContent: 'space-between' },
  aspectCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: space.m,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.m,
    marginRight: 8,
  },
  menuRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 12 },
  menuIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  posePreview: {
    width: 82,
    height: 108,
    borderRadius: radii.m,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.blackSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  poseCue: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: radii.s,
    marginBottom: 4,
    backgroundColor: colors.blackSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  poseCueActive: { backgroundColor: colors.yellow, borderColor: colors.yellow },
});
