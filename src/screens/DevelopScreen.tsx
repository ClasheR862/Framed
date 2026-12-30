import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radii, space } from '../theme/tokens';
import { Txt } from '../components/Txt';
import { Button, Segmented, Slider, Toast } from '../components/Controls';
import { ProSheet } from '../components/ProSheet';
import {
  BackIcon,
  CheckIcon,
  CompareIcon,
  DownloadIcon,
  EffectsIcon,
  FrameIcon,
  HeartIcon,
  LooksIcon,
  SlidersIcon,
  SparkIcon,
} from '../components/Icons';
import { develop, fitWithin } from '../develop/engine';
import { LOOKS, applyLook, getLook, gradeSignature, recipeSignature } from '../develop/looks';
import { FRAME_STYLES } from '../develop/engine';
import { encodeJpeg, toDataUri } from '../develop/io';
import { formatStamp, effectsAreNeutral, lightIsNeutral, type FrameStyle, type Recipe } from '../develop/types';
import { loadEntryPixels, loadPreviewPixels } from '../lib/photoSource';
import { saveToGallery } from '../lib/export';
import { useApp } from '../state/store';
import { useNav } from '../nav/nav';
import type { ImagePixels } from '../develop/types';

type Tab = 'looks' | 'adjust' | 'effects' | 'frames';

export function DevelopScreen({ photoId }: { photoId: string }) {
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { photos, updatePhoto, pro, toggleFavorite } = useApp();
  const entry = photos.find((p) => p.id === photoId);

  const [tab, setTab] = useState<Tab>('looks');
  const [recipe, setRecipe] = useState<Recipe | null>(() => {
    if (!entry) return null;
    const seeded = entry.recipe;
    // the Specs frame prints what you shot it with; the shot knows, the recipe may not
    return seeded.specLine ? seeded : { ...seeded, specLine: entry.specLine };
  });
  const [preview, setPreview] = useState<ImagePixels | null>(null);
  const [full, setFull] = useState<ImagePixels | null>(null);
  const [uri, setUri] = useState<string | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [frameThumbs, setFrameThumbs] = useState<Record<string, string>>({});
  const [rendering, setRendering] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveStage, setSaveStage] = useState<string | null>(null);
  const savingRef = useRef(false);
  const [toast, setToast] = useState<string | null>(null);
  const [proSheet, setProSheet] = useState<{ open: boolean; reason?: string }>({ open: false });
  const [comparing, setComparing] = useState(false);
  const [originalUri, setOriginalUri] = useState<string | null>(null);

  /* load the photo */
  useEffect(() => {
    if (!entry) return;
    let alive = true;
    void (async () => {
      const prev = await loadPreviewPixels(entry.id, entry.uri, 760);
      if (!alive) return;
      setPreview(prev);
      setLoadState(prev ? 'ready' : 'missing');
      const src = await loadEntryPixels(entry.id, entry.uri);
      if (!alive) return;
      setFull(src);
      if (prev) setOriginalUri(toDataUri(encodeJpeg(prev, 0.8)));
    })();
    return () => {
      alive = false;
    };
  }, [entry?.id, entry?.uri]);

  /* a smaller source for the interactive pass, and a tiny one for thumbnails */
  const previewSmall = useMemo(() => (preview ? fitWithin(preview, 420) : null), [preview]);
  const thumbBase = useMemo(() => (preview ? fitWithin(preview, 170) : null), [preview]);

  const renderSig = useRef('');

  /**
   * Two-stage preview: a 420px pass within a frame or two of the change so the
   * slider tracks your thumb, then the sharp 760px pass once you stop. The old
   * version rendered the full preview *twice* (the second image was never shown
   * anywhere) on every single slider tick.
   */
  useEffect(() => {
    if (!preview || !previewSmall || !recipe) return;
    const sig = recipeSignature(recipe);
    if (renderSig.current === sig) return;
    setRendering(true);
    const fast = setTimeout(() => {
      try {
        setUri(toDataUri(encodeJpeg(develop(previewSmall, recipe), 0.6)));
      } catch {
        /* the sharp pass below will report it */
      }
    }, 60);
    const sharp = setTimeout(() => {
      try {
        const out = develop(preview, recipe);
        setUri(toDataUri(encodeJpeg(out, 0.86)));
        renderSig.current = sig;
        const thumb = toDataUri(encodeJpeg(fitWithin(out, 150), 0.62));
        if (entry && entry.thumbUri !== thumb) updatePhoto(entry.id, { thumbUri: thumb });
      } catch {
        setToast('Could not develop that');
      } finally {
        setRendering(false);
      }
    }, 260);
    return () => {
      clearTimeout(fast);
      clearTimeout(sharp);
    };
  }, [preview, previewSmall, recipe, entry?.id]);

  /* frame thumbnails: only the grade matters, not which frame is selected */
  const gradeSig = useMemo(() => (recipe ? gradeSignature(recipe) : ''), [recipe]);
  const thumbsSig = useRef('');
  useEffect(() => {
    if (!thumbBase || !recipe || tab !== 'frames') return;
    if (thumbsSig.current === gradeSig) return;
    const t = setTimeout(() => {
      const out: Record<string, string> = {};
      for (const f of FRAME_STYLES) {
        try {
          out[f.id] = toDataUri(encodeJpeg(develop(thumbBase, { ...recipe, frameStyle: f.id }), 0.7));
        } catch {
          /* skip */
        }
      }
      thumbsSig.current = gradeSig;
      setFrameThumbs(out);
    }, 120);
    return () => clearTimeout(t);
  }, [thumbBase, recipe, gradeSig, tab]);

  /* persist the recipe */
  useEffect(() => {
    if (!recipe || !entry) return;
    if (JSON.stringify(recipe) === JSON.stringify(entry.recipe)) return;
    const t = setTimeout(() => updatePhoto(entry.id, { recipe }), 300);
    return () => clearTimeout(t);
  }, [recipe, entry?.id]);

  const patch = useCallback((p: Partial<Recipe>) => {
    setRecipe((r) => (r ? { ...r, ...p } : r));
  }, []);

  const patchLight = (k: keyof Recipe['light'], v: number) =>
    setRecipe((r) => (r ? { ...r, light: { ...r.light, [k]: v } } : r));
  const patchEffect = (k: keyof Recipe['effects'], v: number | Recipe['effects']['leakColor']) =>
    setRecipe((r) => (r ? { ...r, effects: { ...r.effects, [k]: v as never } } : r));

  const pickLook = (lookId: string) => {
    const look = getLook(lookId);
    if (look.pro && !pro) {
      setProSheet({ open: true, reason: `${look.name} is a Pro look` });
      return;
    }
    setRecipe((r) => (r ? applyLook(r, lookId) : r));
  };

  const save = async () => {
    // `saving` is state, so two taps inside one frame both passed the old guard and
    // exported twice. A ref closes that window.
    if (savingRef.current) return;
    if (!recipe) return;
    if (!full) {
      setToast('The photo for this frame is no longer on this device');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      setSaveStage(pro ? 'Developing at full size' : 'Developing');
      // developing and encoding are synchronous and take the better part of a
      // second, which would otherwise swallow the state change above and leave the
      // button looking dead. Let this frame paint first.
      await new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
      const out = develop(fitWithin(full, pro ? 3200 : 1600), recipe);
      setSaveStage('Writing the file');
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      const bytes = encodeJpeg(out, 0.94);
      const res = await saveToGallery(bytes, `cadre-${entry?.id ?? 'frame'}.jpg`);
      const kb = Math.round(bytes.length / 1024);
      setToast(res.ok ? `${res.message} · ${out.width}×${out.height} · ${kb} KB` : res.message);
    } catch {
      setToast('Could not save');
    } finally {
      savingRef.current = false;
      setSaveStage(null);
      setSaving(false);
    }
  };

  if (!entry) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + 40 }]}>
        <Txt variant="body">That frame is gone.</Txt>
        <Button label="Back" onPress={nav.back} style={{ marginTop: space.l }} />
      </View>
    );
  }

  if (!recipe) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + 40 }]}>
        <ActivityIndicator color={colors.yellow} />
      </View>
    );
  }

  const imageWidth = width - space.l * 2;
  const imageHeight = Math.min(imageWidth * 1.28, 470);
  const lookChanged = recipe.lookId !== LOOKS[0].id || !lightIsNeutral(recipe.light);
  const adjustDot = !lightIsNeutral(recipe.light) || recipe.saturation !== 0;
  const effectsDot = !effectsAreNeutral(recipe.effects);
  const framesDot = recipe.frameStyle !== 'none' || recipe.dateStamp;

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 150 + insets.bottom }}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
          <Pressable testID="develop-back" onPress={nav.back} hitSlop={12} style={styles.iconBtn}>
            <BackIcon size={20} color={colors.text} />
          </Pressable>
          <View style={{ alignItems: 'center' }}>
            <Txt variant="micro" color={colors.textDim}>
              {new Date(entry.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
            </Txt>
            <Txt variant="caption" color={colors.text}>
              Develop
            </Txt>
          </View>
          <Pressable onPress={() => toggleFavorite(entry.id)} hitSlop={12} style={styles.iconBtn}>
            <HeartIcon size={18} color={entry.favorite ? colors.yellow : colors.text} filled={entry.favorite} />
          </Pressable>
        </View>

        <View style={{ alignItems: 'center', marginTop: space.s }}>
          <Pressable
            onPressIn={() => setComparing(true)}
            onPressOut={() => setComparing(false)}
            style={{ width: imageWidth, height: imageHeight }}
          >
            {uri ? (
              <Image
                source={{ uri: comparing && originalUri ? originalUri : uri }}
                style={{ width: '100%', height: '100%', borderRadius: 2 }}
                resizeMode="contain"
              />
            ) : loadState === 'missing' ? (
              <View style={styles.loadingBox}>
                <Txt variant="micro" color={colors.coral}>
                  Photo missing
                </Txt>
                <Txt variant="caption" color={colors.textDim} style={{ marginTop: 8, textAlign: 'center' }}>
                  This frame’s image is no longer stored on this device. The recipe is still here.
                </Txt>
              </View>
            ) : (
              <View style={styles.loadingBox}>
                <ActivityIndicator color={colors.yellow} />
                <Txt variant="micro" color={colors.textDim} style={{ marginTop: 10 }}>
                  Developing
                </Txt>
              </View>
            )}
            {rendering && (
              <View style={styles.renderingBadge}>
                <ActivityIndicator size="small" color={colors.black} />
              </View>
            )}
            {comparing && (
              <View style={styles.compareBadge}>
                <Txt variant="micro" color={colors.black}>
                  Original
                </Txt>
              </View>
            )}
          </Pressable>
          <Pressable
            onPressIn={() => setComparing(true)}
            onPressOut={() => setComparing(false)}
            style={styles.compareHint}
            hitSlop={8}
          >
            <CompareIcon size={14} color={colors.textDim} />
            <Txt variant="micro" color={colors.textDim} style={{ marginLeft: 5 }}>
              Hold to compare
            </Txt>
          </Pressable>
        </View>

        <View style={{ marginTop: space.m }}>
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { id: 'looks', label: 'Looks', dot: lookChanged },
              { id: 'adjust', label: 'Adjust', dot: adjustDot },
              { id: 'effects', label: 'Effects', dot: effectsDot },
              { id: 'frames', label: 'Frames', dot: framesDot },
            ]}
          />
        </View>

        {tab === 'looks' && (
          <View style={{ marginTop: space.l }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.lookRow}>
              {LOOKS.map((look) => {
                const active = look.id === recipe.lookId;
                const locked = look.pro && !pro;
                return (
                  <Pressable key={look.id} testID={`look-${look.id}`} onPress={() => pickLook(look.id)} style={styles.lookCell}>
                    <View style={[styles.lookThumb, active && styles.lookThumbActive, { backgroundColor: look.swatch[0] }]}>
                      <View style={[styles.lookThumbInner, { backgroundColor: look.swatch[1] }]} />
                      {locked && (
                        <View style={styles.lockBadge}>
                          <SparkIcon size={10} />
                        </View>
                      )}
                      {active && (
                        <View style={styles.lookCheck}>
                          <CheckIcon size={10} color={colors.black} strokeWidth={3.4} />
                        </View>
                      )}
                    </View>
                    <Txt variant="micro" color={active ? colors.yellow : colors.textDim} style={{ marginTop: 7 }}>
                      {look.name}
                    </Txt>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={{ paddingHorizontal: space.l, marginTop: space.s }}>
              <Txt variant="body" color={colors.textDim}>
                {getLook(recipe.lookId).note}
              </Txt>
            </View>
          </View>
        )}

        {tab === 'adjust' && (
          <View style={styles.panel}>
            <Txt variant="label" color={colors.textDim} style={styles.panelTitle}>
              Light
            </Txt>
            <Slider label="Exposure" value={recipe.light.exposure} onChange={(v) => patchLight('exposure', v)} />
            <Slider label="Contrast" value={recipe.light.contrast} onChange={(v) => patchLight('contrast', v)} />
            <Slider label="Highlights" value={recipe.light.highlights} onChange={(v) => patchLight('highlights', v)} />
            <Slider label="Shadows" value={recipe.light.shadows} onChange={(v) => patchLight('shadows', v)} />
            <Slider label="Whites" value={recipe.light.whites} onChange={(v) => patchLight('whites', v)} />
            <Slider label="Blacks" value={recipe.light.blacks} onChange={(v) => patchLight('blacks', v)} />
            <Slider label="Fade" value={recipe.light.fade} min={0} max={100} onChange={(v) => patchLight('fade', v)} />
            <Txt variant="label" color={colors.textDim} style={styles.panelTitle}>
              Colour
            </Txt>
            <Slider label="Saturation" value={recipe.saturation} onChange={(v) => patch({ saturation: v })} />
            <Slider label="Temperature" value={recipe.light.temperature} onChange={(v) => patchLight('temperature', v)} />
            <Slider label="Tint" value={recipe.light.tint} onChange={(v) => patchLight('tint', v)} />
          </View>
        )}

        {tab === 'effects' && (
          <View style={styles.panel}>
            <Txt variant="label" color={colors.textDim} style={styles.panelTitle}>
              Effects
            </Txt>
            <Slider label="Grain" value={recipe.effects.grain} min={0} max={100} onChange={(v) => patchEffect('grain', v)} />
            <Slider label="Grain size" value={recipe.effects.grainSize} min={0} max={100} onChange={(v) => patchEffect('grainSize', v)} />
            <Slider label="Halation" value={recipe.effects.halation} min={0} max={100} onChange={(v) => patchEffect('halation', v)} />
            <Slider label="Glow" value={recipe.effects.glow} min={0} max={100} onChange={(v) => patchEffect('glow', v)} />
            <Slider label="Vignette" value={recipe.effects.vignette} min={0} max={100} onChange={(v) => patchEffect('vignette', v)} />
            <Slider label="Light leak" value={recipe.effects.leak} min={0} max={100} onChange={(v) => patchEffect('leak', v)} />
            <View style={styles.leakRow}>
              {(['amber', 'coral', 'ice'] as const).map((c) => (
                <Pressable
                  key={c}
                  onPress={() => patchEffect('leakColor', c)}
                  style={[
                    styles.leakChip,
                    recipe.effects.leakColor === c && { borderColor: colors.yellow },
                  ]}
                >
                  <View
                    style={[
                      styles.leakSwatch,
                      { backgroundColor: c === 'amber' ? '#FFA84E' : c === 'coral' ? '#FF6048' : '#78BEFF' },
                    ]}
                  />
                  <Txt variant="micro" color={recipe.effects.leakColor === c ? colors.yellow : colors.textDim}>
                    {c}
                  </Txt>
                </Pressable>
              ))}
            </View>
            <Slider label="Scratches" value={recipe.effects.scratches} min={0} max={100} onChange={(v) => patchEffect('scratches', v)} />
            <Slider label="Dust" value={recipe.effects.dust} min={0} max={100} onChange={(v) => patchEffect('dust', v)} />
          </View>
        )}

        {tab === 'frames' && (
          <View style={{ marginTop: space.l, paddingHorizontal: space.l }}>
            <View style={styles.frameGrid}>
              {FRAME_STYLES.map((f) => {
                const active = f.id === recipe.frameStyle;
                const locked = !!f.pro && !pro;
                return (
                  <Pressable
                    key={f.id}
                    testID={`frame-${f.id}`}
                    onPress={() => {
                      if (locked) {
                        setProSheet({ open: true, reason: `${f.label} is a Pro frame` });
                        return;
                      }
                      patch({ frameStyle: f.id as FrameStyle });
                    }}
                    style={[styles.frameCell, active && { borderColor: colors.yellow }]}
                  >
                    {frameThumbs[f.id] ? (
                      <Image source={{ uri: frameThumbs[f.id] }} style={styles.frameThumb} resizeMode="contain" />
                    ) : (
                      <View style={[styles.frameThumb, { backgroundColor: '#1B1B1D' }]} />
                    )}
                    <Txt variant="micro" color={active ? colors.yellow : colors.textDim} style={{ marginTop: 6 }}>
                      {f.label}
                    </Txt>
                    {locked && (
                      <View style={styles.lockBadge}>
                        <SparkIcon size={10} />
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
            {loadState === 'missing' ? (
              <Txt variant="micro" color={colors.coral} style={{ marginTop: space.m }}>
                Frame previews need the original photo, which is no longer on this device.
              </Txt>
            ) : null}
            <Pressable
              onPress={() => patch({ dateStamp: !recipe.dateStamp, dateText: recipe.dateText || formatStamp(new Date(entry.createdAt)) })}
              style={styles.toggleRow}
            >
              <View>
                <Txt variant="body">Date stamp</Txt>
                <Txt variant="caption" color={colors.textDim}>
                  Amber dot-matrix, from the day you shot it
                </Txt>
              </View>
              <View style={[styles.switch, recipe.dateStamp && styles.switchOn]}>
                <View style={[styles.switchKnob, recipe.dateStamp && styles.switchKnobOn]} />
              </View>
            </Pressable>
            <Txt variant="micro" color={colors.textFaint} style={{ marginTop: space.l }}>
              {FRAME_STYLES.find((f) => f.id === recipe.frameStyle)?.note}
            </Txt>
          </View>
        )}
      </ScrollView>

      {/* action bar */}
      <View style={[styles.actionBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pressable
          onPress={() => setRecipe((r) => (r ? { ...applyLook(r, r.lookId), frameStyle: 'none', dateStamp: false } : r))}
          style={styles.actionGhost}
        >
          <Txt variant="micro" color={colors.textDim}>
            Reset
          </Txt>
        </Pressable>
        <Button
          testID="save-button"
          label={saving ? (saveStage ?? 'Saving…') : pro ? 'Save full size' : 'Save'}
          icon={<DownloadIcon size={16} color={colors.black} />}
          onPress={save}
          disabled={saving || !full}
          style={{ flex: 1, marginHorizontal: space.m }}
        />
      </View>

      <ProSheet visible={proSheet.open} reason={proSheet.reason} onClose={() => setProSheet({ open: false })} />
      <View style={[styles.toastWrap, { bottom: 100 }]} pointerEvents="none">
        <Toast message={toast} />
      </View>
      <ToastClear message={toast} onDone={() => setToast(null)} />
    </View>
  );
}

function ToastClear({ message, onDone }: { message: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(onDone, 2400);
    return () => clearTimeout(t);
  }, [message, onDone]);
  return null;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.black },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.l,
    paddingBottom: space.s,
  },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  renderingBadge: {
    position: 'absolute',
    right: 8,
    top: 8,
    backgroundColor: colors.yellow,
    borderRadius: 12,
    padding: 5,
  },
  compareBadge: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    backgroundColor: colors.yellow,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  compareHint: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  lookRow: { paddingHorizontal: space.l, gap: 12 },
  lookCell: { alignItems: 'center', width: 76 },
  lookThumb: {
    width: 76,
    height: 100,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: 'transparent',
    overflow: 'hidden',
  },
  lookThumbActive: { borderColor: colors.yellow },
  lookThumbInner: { flex: 1, margin: 0, opacity: 0.9, marginTop: 46 },
  lockBadge: {
    position: 'absolute',
    right: 4,
    top: 4,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 6,
    padding: 3,
  },
  lookCheck: {
    position: 'absolute',
    left: 4,
    bottom: 4,
    backgroundColor: colors.yellow,
    borderRadius: 8,
    width: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panel: { paddingHorizontal: space.l, marginTop: space.l },
  panelTitle: { marginTop: space.s, marginBottom: space.m },
  leakRow: { flexDirection: 'row', gap: 8, marginBottom: space.l },
  leakChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.line,
  },
  leakSwatch: { width: 10, height: 10, borderRadius: 5 },
  frameGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  frameCell: {
    width: '31%',
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: radii.m,
    padding: 7,
    alignItems: 'center',
  },
  frameThumb: { width: '100%', height: 82, borderRadius: 4 },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.l,
    paddingVertical: space.m,
    borderTopWidth: 1,
    borderColor: colors.line,
  },
  switch: { width: 46, height: 27, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.16)', padding: 3 },
  switchOn: { backgroundColor: colors.yellow },
  switchKnob: { width: 21, height: 21, borderRadius: 11, backgroundColor: colors.white },
  switchKnobOn: { backgroundColor: colors.black, alignSelf: 'flex-end' },
  actionBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.l,
    paddingTop: space.m,
    backgroundColor: 'rgba(10,10,10,0.94)',
    borderTopWidth: 1,
    borderColor: colors.line,
  },
  actionGhost: { paddingVertical: 12, paddingHorizontal: 6 },
  toastWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
});
