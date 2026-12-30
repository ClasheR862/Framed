import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Camera, CameraView, type CameraType, type FlashMode } from 'expo-camera';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { decodeJpeg, base64ToBytes, encodeJpeg } from '../develop/io';
import { fitWithin } from '../develop/engine';
import type { ImagePixels } from '../develop/types';
import { cropDemo, loadDemoPixels, type DemoView } from './demoScene';

export type CapturedBytes = { bytes: Uint8Array; width: number; height: number };

export type CameraStageHandle = {
  /** low-res frame for scene analysis */
  snapshot: () => Promise<ImagePixels | null>;
  /** full-size photo bytes, ready to store */
  capture: () => Promise<CapturedBytes | null>;
  isDemo: () => boolean;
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
  onReady?: () => void;
};

export const CameraStage = forwardRef<CameraStageHandle, Props>(function CameraStage(
  { facing, flash, torch, zoom, demo, demoView, viewportAspect, style, onDemoFallback, onReady },
  ref,
) {
  const camRef = useRef<CameraView | null>(null);
  const [permission, setPermission] = useState<{ granted: boolean; canAsk: boolean } | null>(null);
  const [demoImageUri, setDemoImageUri] = useState<string | null>(null);
  const [useDemo, setUseDemo] = useState(demo);
  const demoPixelsRef = useRef<ImagePixels | null>(null);

  useEffect(() => setUseDemo(demo), [demo]);

  /**
   * What is actually on screen is the demo if we were told to demo *or* the
   * camera is not granted. Capture has to follow the same rule, otherwise
   * coming back from the library leaves a shutter that silently does nothing
   * while the demo image is showing.
   */
  const demoMode = useDemo || !permission?.granted;

  // keep the latest callback without making the permission effect re-run
  const fallbackRef = useRef(onDemoFallback);
  fallbackRef.current = onDemoFallback;
  const toldRef = useRef(false);
  const reportDemo = useCallback((reason: string) => {
    if (toldRef.current) return;
    toldRef.current = true;
    fallbackRef.current?.(reason);
  }, []);

  // explicit permission state machine: no unhandled rejections if the platform can't answer
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const current = await Camera.getCameraPermissionsAsync();
        if (!alive) return;
        if (current?.granted) {
          setPermission({ granted: true, canAsk: false });
          return;
        }
        const asked = await Camera.requestCameraPermissionsAsync();
        if (!alive) return;
        setPermission({ granted: !!asked?.granted, canAsk: !!asked?.canAskAgain });
        if (!asked?.granted) reportDemo('No camera here — using the demo scene');
      } catch {
        if (alive) {
          setPermission({ granted: false, canAsk: false });
          reportDemo('Camera unavailable — using the demo scene');
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [reportDemo]);

  // if the camera never comes up (browser iframe, emulator with no camera), fall back
  useEffect(() => {
    if (useDemo) return;
    const t = setTimeout(() => {
      onDemoFallback?.('Camera did not start — using the demo scene');
      setUseDemo(true);
    }, 5000);
    return () => clearTimeout(t);
  }, [useDemo, onDemoFallback]);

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

  useImperativeHandle(ref, () => ({ snapshot, capture, isDemo: () => demoMode }), [snapshot, capture, demoMode]);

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
        onCameraReady={onReady}
        animateShutter={false}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
});
