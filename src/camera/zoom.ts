import type { ImagePixels } from '../develop/types';

/**
 * Zoom that means what the pill says.
 *
 * The camera's own zoom is a 0..1 fraction of whatever the device can do, which is
 * not a "5x" and is often not supported at all (most browsers ignore it). So the
 * factor is ours: the preview is scaled, and the captured photo is cropped by the
 * same factor. What you framed is what you get, on every platform.
 */
export const ZOOM_PRESETS = [1, 2, 3, 5] as const;
export type ZoomPreset = (typeof ZOOM_PRESETS)[number];

/** the nearest preset to an arbitrary suggestion (a cloud scanner can send 1.6) */
export function nearestPreset(factor: number): number {
  if (!Number.isFinite(factor) || factor <= 1) return 1;
  return ZOOM_PRESETS.reduce((best, z) => (Math.abs(z - factor) < Math.abs(best - factor) ? z : best), 1);
}

/**
 * Best-effort hardware zoom for a platform that supports it: a 0..1 fraction, on the
 * assumption that the device tops out around 8x. Only ever a bonus — the crop is what
 * guarantees the framing.
 */
export function hardwareZoom(factor: number, assumedMax = 8): number {
  if (!Number.isFinite(factor) || factor <= 1) return 0;
  return Math.min(1, (factor - 1) / Math.max(1, assumedMax - 1));
}

/** the rectangle to keep, normalised 0..1, centred */
export function cropRectFor(factor: number): { x: number; y: number; w: number; h: number } {
  const f = Math.max(1, Number.isFinite(factor) ? factor : 1);
  const w = 1 / f;
  return { x: (1 - w) / 2, y: (1 - w) / 2, w, h: w };
}

/**
 * Centre-crop pixels by `factor`, sampling so the result stays sharp at the new size.
 * A 5x crop of a 4000px frame is still 800px — perfectly usable — whereas scaling the
 * whole frame and re-encoding would throw away detail the sensor did capture.
 */
export function cropPixels(px: ImagePixels, factor: number): ImagePixels {
  const r = cropRectFor(factor);
  if (r.w >= 0.999) return px;
  const x0 = Math.round(r.x * px.width);
  const y0 = Math.round(r.y * px.height);
  const w = Math.max(1, Math.round(r.w * px.width));
  const h = Math.max(1, Math.round(r.h * px.height));
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const src = ((y0 + y) * px.width + x0) * 4;
    out.set(px.data.subarray(src, src + w * 4), y * w * 4);
  }
  return { data: out, width: w, height: h };
}
