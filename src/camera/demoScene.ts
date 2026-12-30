import { Platform } from 'react-native';
import { Asset } from 'expo-asset';
import { decodeJpeg } from '../develop/io';
import type { ImagePixels } from '../develop/types';

/**
 * Demo scene.
 *
 * The browser preview (and any device without a usable camera) gets a real photograph to
 * point at, and dragging the preview *moves the world* so the guidance loop can be
 * exercised without a camera. Everything downstream — analysis, framing, develop,
 * library — runs on it exactly as it would on a live frame.
 */
let demoCache: ImagePixels | null = null;
const DEMO_MODULE = require('../../assets/demo-scene.jpg');

async function bytesFromAsset(): Promise<Uint8Array | null> {
  try {
    const asset = Asset.fromModule(DEMO_MODULE);
    if (Platform.OS === 'web') {
      if (!asset.uri) return null;
      const res = await fetch(asset.uri);
      const buf = await res.arrayBuffer();
      return new Uint8Array(buf);
    }
    await asset.downloadAsync();
    const uri = asset.localUri ?? asset.uri;
    if (!uri) return null;
    const { File } = require('expo-file-system') as typeof import('expo-file-system');
    const file = new File(uri);
    return await file.bytes();
  } catch {
    return null;
  }
}

function synthetic(): ImagePixels {
  // last-resort gradient so the app never shows a black hole
  const w = 600;
  const h = 800;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      data[i] = 60 + (x / w) * 120;
      data[i + 1] = 90 + (y / h) * 90;
      data[i + 2] = 120 + ((x + y) / (w + h)) * 60;
      data[i + 3] = 255;
    }
  }
  return { data, width: w, height: h };
}

export async function loadDemoPixels(): Promise<ImagePixels> {
  if (demoCache) return demoCache;
  const bytes = await bytesFromAsset();
  if (bytes && bytes.length > 1000) {
    try {
      demoCache = decodeJpeg(bytes);
      return demoCache;
    } catch {
      /* fall through */
    }
  }
  demoCache = synthetic();
  return demoCache;
}

export type DemoView = { panX: number; panY: number; zoom: number };

/** crops the demo scene the way the camera would be pointing */
export function cropDemo(src: ImagePixels, view: DemoView, viewportAspect: number): ImagePixels {
  const zoom = Math.max(1, Math.min(4, view.zoom));
  const cropW = src.width / zoom;
  const cropH = Math.min(src.height, cropW / Math.max(0.4, viewportAspect));
  const maxX = Math.max(0, src.width - cropW);
  const maxY = Math.max(0, src.height - cropH);
  const cx = (0.5 + view.panX * 0.5) * maxX;
  const cy = (0.5 + view.panY * 0.5) * maxY;
  const x0 = Math.max(0, Math.min(maxX, Math.round(cx)));
  const y0 = Math.max(0, Math.min(maxY, Math.round(cy)));
  const w = Math.round(cropW);
  const h = Math.round(cropH);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(src.height - 1, y0 + y);
    for (let x = 0; x < w; x++) {
      const sx = Math.min(src.width - 1, x0 + x);
      const si = (sy * src.width + sx) * 4;
      const di = (y * w + x) * 4;
      out[di] = src.data[si];
      out[di + 1] = src.data[si + 1];
      out[di + 2] = src.data[si + 2];
      out[di + 3] = 255;
    }
  }
  return { data: out, width: w, height: h };
}
