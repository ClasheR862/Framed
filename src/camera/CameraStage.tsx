import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Camera, CameraView, type CameraType, type FlashMode } from 'expo-camera';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { decodeJpeg, base64ToBytes, encodeJpeg } from '../develop/io';
import { fitWithin } from '../develop/engine';
import type { ImagePixels } from '../develop/types';
import { cropDemo, loadDemoPixels, type DemoView } from './demoScene';
import { classifyCamera, readCameraEnv, type CameraEnv, type CameraVerdict } from './permissions';

export type CapturedBytes = { bytes: Uint8Array; width: number; height: number };

export type CameraStageHandle = {
  /** low-res frame for scene analysis */
  snapshot: () => Promise<ImagePixels | null>;
  /** full-size photo bytes, ready to store */
  capture: () => Promise<CapturedBytes | null>;
  isDemo: () => boolean;
  /** ask the platform for the camera again, without reloading the app */
  retry: () => Promise<void>;
};

type Props = {
  facing: CameraType;
  flash: FlashMode;
  torch: boolean;
  zoom: number;
  /** 0..1 expo zoom range */
  demo: boolean;
  demoView: DemoView;
  viewportAspect: number;
  style?: StyleProp<ViewStyle>;
  onDemoFallback?: (reason: string) => void;
  /** the classified reason the camera is unavailable, for the banner */
  onCameraBlocked?: (verdict: CameraVerdict) => void;
  onReady?: () => void;
};

export const CameraStage = forwardRef<CameraStageHandle, Props>(function CameraStage(
  { facing, flash, torch, zoom, demo, demoView, viewportAspect, style, onDemoFallback, onCameraBlocked, onReady },
  ref,
) {
  const camRef = useRef<CameraView | null>(null);
  const [verdict, setVerdict] = useState<CameraVerdict>(
    classifyCamera({ ...readCameraEnv(), granted: null }),
  );
  const [demoImageUri, setDemoImageUri] = useState<string | null>(null);
  const [useDemo, setUseDemo] = useState(demo);
  /** the real camera has actually produced a preview */
  const [live, setLive] = useState(false);
  const demoPixelsRef = useRef<ImagePixels | null>(null);

  useEffect(() => setUseDemo(demo), [demo]);

  /**
   * What is actually on screen is the demo if we were told to demo *or* the
   * camera is not granted. Capture has to follow the same rule, otherwise
   * coming back from the library leaves a shutter that silently does nothing
   * while the demo image is showing.
   */
  // Demo only once we know the camera is genuinely unavailable. While the permission
  // prompt is open we show a neutral "starting" state: a stock photo appearing under a
  // live-camera UI is exactly what makes people think the app is broken.
  const demoMode = useDemo || (verdict.block !== 'ok' && verdict.block !== 'pending');

  // keep the latest callbacks without making the permission effect re-run
  const fallbackRef = useRef(onDemoFallback);
  fallbackRef.current = onDemoFallback;
  const blockedRef = useRef(onCameraBlocked);
  blockedRef.current = onCameraBlocked;
  const toldRef = useRef(false);
  const reportDemo = useCallback((reason: string) => {
    if (toldRef.current) return;
    toldRef.current = true;
    fallbackRef.current?.(reason);
  }, []);

  /**
   * Ask for the camera and classify what came back.
   *
   * This runs on mount and again whenever the user taps "Try camera": the old
   * one-shot effect meant a dismissed prompt could never be undone without
   * reloading the app, which read as "the camera is broken".
   */
  const envRef = useRef<CameraEnv>(readCameraEnv());
  const aliveRef = useRef(true);
  const checkCamera = useCallback(async () => {
    const env = envRef.current;
    setVerdict(classifyCamera({ ...env, granted: null }));

    const settle = (next: CameraVerdict) => {
      if (!aliveRef.current) return;
      setVerdict(next);
      if (next.block === 'ok') {
        setUseDemo(false);
        return;
      }
      if (next.block === 'pending') return;
      // the demo stands in, but the reason goes up to the banner so the user can act
      setUseDemo(true);
      fallbackRef.current?.(`${next.headline} — using the demo scene`);
      blockedRef.current?.(next);
    };

    try {
      const current = await Camera.getCameraPermissionsAsync().catch(() => null);
      if (!aliveRef.current) return;
      if (current?.granted) {
        settle(classifyCamera({ ...env, granted: true }));
        return;
      }
      const asked = await Camera.requestCameraPermissionsAsync();
      if (!aliveRef.current) return;
      settle(classifyCamera({ ...env, granted: !!asked?.granted, canAskAgain: !!asked?.canAskAgain }));
    } catch {
      if (aliveRef.current) settle(classifyCamera({ ...env, threw: true }));
    }
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    envRef.current = readCameraEnv();
    void checkCamera();
    return () => {
      aliveRef.current = false;
    };
  }, [checkCamera]);

  /** re-ask without a reload: the user may have just allowed the camera */
  const retry = useCallback(async () => {
    setUseDemo(false);
    await checkCamera();
  }, [checkCamera]);

  /**
   * Permission granted is not the same as pixels on screen: another app can hold the
   * camera, the stream can stall, or a browser can hand over a track that never
   * starts. If nothing has painted after a generous wait, say so instead of leaving
   * a black rectangle under a live-camera UI.
   */
  useEffect(() => {
    if (useDemo || live) return;
    const t = setTimeout(() => {
      if (!aliveRef.current || live) return;
      const verdictNow: CameraVerdict = {
        block: 'error',
        headline: 'The camera did not start',
        detail: 'The camera was allowed but never produced a picture — another app may be using it. Try again, or keep shooting the demo scene.',
        retryable: true,
      };
      setVerdict(verdictNow);
      setUseDemo(true);
      fallbackRef.current?.(`${verdictNow.headline} — using the demo scene`);
      blockedRef.current?.(verdictNow);
    }, 12000);
    return () => clearTimeout(t);
  }, [useDemo, live]);

  useEffect(() => {
    if (!demoMode || demoImageUri) return;
    void (async () => {
      const px = await loadDemoPixels();
      demoPixelsRef.current = px;
      try {
        const bytes = encodeJpeg(fitWithin(px, 1100), 0.86);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        const b64 = globalThis.btoa ? globalThis.btoa(binary) : '';
        setDemoImageUri(`data:image/jpeg;base64,${b64}`);
      } catch {
        setDemoImageUri(null);
      }
    })();
  }, [demoMode, demoImageUri]);

  const snapshot = useCallback(async (): Promise<ImagePixels | null> => {
    if (demoMode) {
      const src = demoPixelsRef.current ?? (await loadDemoPixels());
      demoPixelsRef.current = src;
      // analyse a small crop, not the full-res scene
      return fitWithin(cropDemo(fitWithin(src, 420), demoView, viewportAspect), 320);
    }
    try {
      const pic = await camRef.current?.takePictureAsync({ quality: 0.3, base64: true, shutterSound: false });
      if (!pic?.base64) return null;
      return fitWithin(decodeJpeg(pic.base64), 320);
    } catch {
      return null;
    }
  }, [demoMode, demoView, viewportAspect]);

  const capture = useCallback(async (): Promise<CapturedBytes | null> => {
    if (demoMode) {
      const src = demoPixelsRef.current ?? (await loadDemoPixels());
      const px = cropDemo(src, demoView, viewportAspect);
      return { bytes: encodeJpeg(px, 0.94), width: px.width, height: px.height };
    }
    try {
      const pic = await camRef.current?.takePictureAsync({ quality: 0.95, base64: true, shutterSound: false });
      if (!pic) return null;
      // shrink to a sane editing size; the original stays on the camera roll if the user wants it
      try {
        const res = await manipulateAsync(pic.uri, [{ resize: { width: Math.min(pic.width ?? 2400, 2400) } }], {
          compress: 0.92,
          format: SaveFormat.JPEG,
          base64: true,
        });
        if (res.base64) {
          return { bytes: base64ToBytes(res.base64), width: res.width, height: res.height };
        }
      } catch {
        /* fall back to the raw capture */
      }
      if (pic.base64) return { bytes: base64ToBytes(pic.base64), width: pic.width ?? 0, height: pic.height ?? 0 };
      return null;
    } catch {
      return null;
    }
  }, [demoMode, demoView, viewportAspect]);

  useImperativeHandle(ref, () => ({ snapshot, capture, isDemo: () => demoMode, retry }), [snapshot, capture, demoMode, retry]);

  if (!demoMode && verdict.block === 'pending') {
    // Do not mount the camera view before we are allowed to: on the web the view
    // itself calls getUserMedia, so mounting it early fires a second prompt on top
    // of the one we are already waiting on.
    return (
      <View style={[styles.fill, style, styles.starting]}>
        <ActivityIndicator color="#F5E400" />
      </View>
    );
  }

  if (demoMode) {
    const zoomK = Math.max(1, Math.min(4, demoView.zoom));
    return (
      <View style={[styles.fill, style]}>
        {demoImageUri ? (
          <Image
            source={{ uri: demoImageUri }}
            style={[
              styles.fill,
              {
                transform: [
                  { scale: zoomK * 1.08 },
                  { translateX: -demoView.panX * 44 },
                  { translateY: -demoView.panY * 44 },
                ],
              },
            ]}
            resizeMode="cover"
          />
        ) : (
          <View style={[styles.fill, { backgroundColor: '#15161A' }]} />
        )}
      </View>
    );
  }

  return (
    <View style={[styles.fill, style]}>
      <CameraView
        ref={camRef}
        style={styles.fill}
        facing={facing}
        flash={flash}
        enableTorch={torch}
        zoom={zoom}
        onCameraReady={() => {
          setLive(true);
          onReady?.();
        }}
        animateShutter={false}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  starting: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#0A0A0A' },
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
});
