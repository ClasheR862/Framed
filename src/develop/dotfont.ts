import type { ImagePixels } from './types';

/**
 * A 5x7 dot-matrix face, drawn by hand.
 *
 * The date stamp and the rebate text on Framed are dot-matrix, and that single detail
 * is a big part of why their exports look like film scans rather than Instagram edits.
 * Rather than ship a font file we draw the glyphs ourselves: no licensing, identical
 * output on web and Android, and it stays crisp at any size.
 */
const GLYPHS: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  "'": ['00100', '00100', '01000', '00000', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '·': ['00000', '00000', '00000', '00100', '00000', '00000', '00000'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '×': ['00000', '10001', '01010', '00100', '01010', '10001', '00000'],
  '▶': ['01000', '01100', '01110', '01111', '01110', '01100', '01000'],
};

export const DOT_GLYPH_W = 5;
export const DOT_GLYPH_H = 7;

export function dotTextWidth(text: string, scale: number, tracking = 1): number {
  const advance = (DOT_GLYPH_W + tracking) * scale;
  return Math.max(0, text.length * advance - tracking * scale);
}

export type RGB = [number, number, number];

/**
 * Draws `text` into an RGBA buffer. All coordinates in device pixels of that buffer.
 * Returns the drawn width.
 */
export function drawDotText(
  px: ImagePixels,
  text: string,
  x: number,
  y: number,
  opts: { scale: number; color: RGB; alpha?: number; tracking?: number; dotGap?: number },
): number {
  const scale = Math.max(1, Math.round(opts.scale));
  const tracking = opts.tracking ?? 1;
  const gap = opts.dotGap ?? Math.max(0, Math.round(scale * 0.28));
  const alpha = opts.alpha ?? 1;
  const advance = (DOT_GLYPH_W + tracking) * scale;
  let cursor = Math.round(x);
  const top = Math.round(y);

  for (const raw of text.toUpperCase()) {
    const glyph = GLYPHS[raw] ?? GLYPHS[' '];
    for (let gy = 0; gy < DOT_GLYPH_H; gy++) {
      const row = glyph[gy];
      for (let gx = 0; gx < DOT_GLYPH_W; gx++) {
        if (row[gx] !== '1') continue;
        const px0 = cursor + gx * scale;
        const py0 = top + gy * scale;
        fillRect(px, px0, py0, scale - gap, scale - gap, opts.color, alpha);
      }
    }
    cursor += advance;
  }
  return cursor - x;
}

export function fillRect(
  px: ImagePixels,
  x: number,
  y: number,
  w: number,
  h: number,
  color: RGB,
  alpha = 1,
) {
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(px.width, Math.round(x + w));
  const y1 = Math.min(px.height, Math.round(y + h));
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      blendPixel(px, xx, yy, color, alpha);
    }
  }
}

export function blendPixel(px: ImagePixels, x: number, y: number, color: RGB, alpha: number) {
  if (alpha <= 0) return;
  const i = (y * px.width + x) * 4;
  px.data[i] = px.data[i] + (color[0] - px.data[i]) * alpha;
  px.data[i + 1] = px.data[i + 1] + (color[1] - px.data[i + 1]) * alpha;
  px.data[i + 2] = px.data[i + 2] + (color[2] - px.data[i + 2]) * alpha;
  px.data[i + 3] = 255;
}
