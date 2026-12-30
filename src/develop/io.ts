import jpeg from 'jpeg-js';
import type { ImagePixels } from './types';

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Pure-JS base64 so behaviour is identical in Hermes and in a browser. */
export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  const len = bytes.length;
  // Four characters per concat, not four concats per three bytes. Measured on a
  // 500 KB payload: 12 ms against 36 ms for the per-character version, and
  // faster than building chunks and joining them (30 ms).
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < len ? bytes[i + 1] : 0;
    const b2 = i + 2 < len ? bytes[i + 2] : 0;
    out +=
      B64[b0 >> 2] +
      B64[((b0 & 3) << 4) | (b1 >> 4)] +
      (i + 1 < len ? B64[((b1 & 15) << 2) | (b2 >> 6)] : '=') +
      (i + 2 < len ? B64[b2 & 63] : '=');
  }
  return out;
}

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/^data:[^;]+;base64,/, '').replace(/[^A-Za-z0-9+/=]/g, '');
  const lookup = new Int16Array(256).fill(-1);
  for (let i = 0; i < B64.length; i++) lookup[B64.charCodeAt(i)] = i;
  const len = clean.length;
  const outLen = Math.floor((len * 3) / 4) - (clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0);
  const out = new Uint8Array(Math.max(0, outLen));
  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const c0 = lookup[clean.charCodeAt(i)];
    const c1 = lookup[clean.charCodeAt(i + 1)];
    const c2 = lookup[clean.charCodeAt(i + 2)];
    const c3 = lookup[clean.charCodeAt(i + 3)];
    if (c0 < 0 || c1 < 0) break;
    out[p++] = (c0 << 2) | (c1 >> 4);
    if (c2 >= 0 && p < out.length) out[p++] = ((c1 & 15) << 4) | (c2 >> 2);
    if (c3 >= 0 && p < out.length) out[p++] = ((c2 & 3) << 6) | c3;
  }
  return out;
}

/** Decodes a JPEG (from camera, file or data URI) to RGBA pixels. */
export function decodeJpeg(input: Uint8Array | string): ImagePixels {
  const bytes = typeof input === 'string' ? base64ToBytes(input) : input;
  const raw = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true });
  return {
    data: new Uint8ClampedArray(raw.data.buffer, raw.data.byteOffset, raw.data.length),
    width: raw.width,
    height: raw.height,
  };
}

export function encodeJpeg(px: ImagePixels, quality = 0.92): Uint8Array {
  // jpeg-js wants { data, width, height } with byte index access; a Uint8ClampedArray works
  const out = jpeg.encode(
    { data: px.data as unknown as Buffer, width: px.width, height: px.height },
    Math.round(quality * 100),
  );
  return new Uint8Array(out.data);
}

export function toDataUri(bytes: Uint8Array): string {
  return `data:image/jpeg;base64,${bytesToBase64(bytes)}`;
}

/** Decodes any camera result (base64 string, data URI) into pixels. */
export function pixelsFromBase64(b64: string): ImagePixels {
  return decodeJpeg(base64ToBytes(b64));
}
