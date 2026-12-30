import type { Effects, FrameStyle, ImagePixels, Light, Recipe } from './types';
import { getLook, type CurveId } from './looks';
import { dotTextWidth, drawDotText, fillRect, blendPixel, type RGB } from './dotfont';

/**
 * The darkroom. Everything here is plain arithmetic over RGBA bytes so that the exact
 * same code produces the exact same photo on Android, in a browser, and in tests.
 *
 * Order of operations (matters!):
 *   tone curve -> exposure -> contrast -> highlight/shadow -> whites/blacks -> fade
 *   -> temperature/tint (per-channel LUT, so all of the above is one table lookup)
 *   -> look colour matrix -> saturation
 *   -> halation / glow bloom -> light leak -> vignette -> grain -> scratches / dust
 *   -> border -> date stamp
 */

const CURVE_POINTS: Record<CurveId, Array<[number, number]>> = {
  linear: [[0, 0], [1, 1]],
  film: [[0, 0], [0.18, 0.16], [0.5, 0.52], [0.82, 0.86], [1, 1]],
  fade: [[0, 0.07], [0.18, 0.19], [0.5, 0.53], [0.85, 0.87], [1, 0.96]],
  punch: [[0, 0], [0.2, 0.14], [0.5, 0.52], [0.8, 0.88], [1, 1]],
  mono: [[0, 0], [0.2, 0.18], [0.5, 0.5], [0.8, 0.84], [1, 1]],
  warm: [[0, 0.02], [0.2, 0.19], [0.5, 0.53], [0.8, 0.84], [1, 0.98]],
  cool: [[0, 0.01], [0.2, 0.17], [0.5, 0.51], [0.8, 0.85], [1, 1]],
  soft: [[0, 0.03], [0.25, 0.25], [0.5, 0.5], [0.75, 0.76], [1, 0.97]],
};

function curveLut(id: CurveId): Float32Array {
  const pts = CURVE_POINTS[id] ?? CURVE_POINTS.film;
  const out = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let k = 0;
    while (k < pts.length - 2 && t > pts[k + 1][0]) k++;
    const [x0, y0] = pts[k];
    const [x1, y1] = pts[k + 1];
    const f = x1 === x0 ? 0 : (t - x0) / (x1 - x0);
    const smooth = f * f * (3 - 2 * f); // smoothstep keeps the curve from banding
    out[i] = y0 + (y1 - y0) * smooth;
  }
  return out;
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a || 1e-6)));
  return t * t * (3 - 2 * t);
};

export type Grade = {
  lut: Uint8Array; // 3 * 256, interleaved RGB
  saturation: number; // -1..2
  matrix: number[]; // 3x3
};

export function buildGrade(recipe: Recipe): Grade {
  const look = getLook(recipe.lookId);
  const light: Light = recipe.light;
  const base = curveLut(look.curve);
  const lut = new Uint8Array(3 * 256);

  const exposure = Math.pow(2, (light.exposure / 100) * 1.4);
  const contrast = 1 + (light.contrast / 100) * 0.95;
  const temp = light.temperature / 100;
  const tint = light.tint / 100;
  const fade = Math.max(0, light.fade) / 100;
  const gains = [1 + temp * 0.17 + tint * 0.05, 1 - tint * 0.11, 1 - temp * 0.19 + tint * 0.03];

  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < 256; i++) {
      let t = base[i];
      t *= exposure;
      t = (t - 0.5) * contrast + 0.5;

      const hiMask = smoothstep(0.55, 1, t);
      t += (light.highlights / 100) * 0.3 * hiMask;
      const shMask = 1 - smoothstep(0, 0.45, t);
      t += (light.shadows / 100) * 0.32 * shMask;
      t += (light.whites / 100) * 0.16 * t;
      t += (light.blacks / 100) * 0.14 * (1 - Math.min(1, t * 2));

      if (fade > 0) t = t * (1 - fade * 0.5) + fade * 0.19;

      t *= gains[c];
      const v = Math.round(Math.min(1, Math.max(0, t)) * 255);
      lut[c * 256 + i] = v;
    }
  }

  return {
    lut,
    // recipe.saturation is seeded from the look by applyLook(); apply it once, here
    saturation: Math.max(0, Math.min(2.4, 1 + recipe.saturation / 100)),
    matrix: look.matrix ?? IDENTITY,
  };
}

const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];

function gradeInPlace(px: ImagePixels, recipe: Recipe) {
  const { lut, saturation, matrix } = buildGrade(recipe);
  const d = px.data;
  const hasMatrix = matrix.some((v, i) => Math.abs(v - IDENTITY[i]) > 0.001);

  for (let i = 0; i < d.length; i += 4) {
    let r = lut[d[i]];
    let g = lut[256 + d[i + 1]];
    let b = lut[512 + d[i + 2]];

    if (hasMatrix) {
      const nr = r * matrix[0] + g * matrix[1] + b * matrix[2];
      const ng = r * matrix[3] + g * matrix[4] + b * matrix[5];
      const nb = r * matrix[6] + g * matrix[7] + b * matrix[8];
      r = nr;
      g = ng;
      b = nb;
    }

    if (saturation !== 1) {
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = luma + (r - luma) * saturation;
      g = luma + (g - luma) * saturation;
      b = luma + (b - luma) * saturation;
    }

    d[i] = r < 0 ? 0 : r > 255 ? 255 : r;
    d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
    d[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
    d[i + 3] = 255;
  }
}

/* ------------------------------------------------------------------ bloom */

function lumaAt(px: ImagePixels, x: number, y: number): number {
  const i = (y * px.width + x) * 4;
  return (0.2126 * px.data[i] + 0.7152 * px.data[i + 1] + 0.0722 * px.data[i + 2]) / 255;
}

function boxBlur(buf: Float32Array, w: number, h: number, radius: number) {
  if (radius < 1) return;
  const tmp = new Float32Array(buf.length);
  const r = Math.round(radius);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let n = 0;
      for (let k = -r; k <= r; k++) {
        const xx = x + k;
        if (xx < 0 || xx >= w) continue;
        sum += buf[y * w + xx];
        n++;
      }
      tmp[y * w + x] = sum / (n || 1);
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let n = 0;
      for (let k = -r; k <= r; k++) {
        const yy = y + k;
        if (yy < 0 || yy >= h) continue;
        sum += tmp[yy * w + x];
        n++;
      }
      buf[y * w + x] = sum / (n || 1);
    }
  }
}

function sampleMask(mask: Float32Array, w: number, h: number, fx: number, fy: number): number {
  const x = Math.min(w - 1, Math.max(0, fx));
  const y = Math.min(h - 1, Math.max(0, fy));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const tx = x - x0;
  const ty = y - y0;
  const a = mask[y0 * w + x0];
  const b = mask[y0 * w + x1];
  const c = mask[y1 * w + x0];
  const d = mask[y1 * w + x1];
  return a * (1 - tx) * (1 - ty) + b * tx * (1 - ty) + c * (1 - tx) * ty + d * tx * ty;
}

/** halation = warm glow bleeding off the highlights; glow = soft overall bloom */
function applyBloom(px: ImagePixels, effects: Effects) {
  if (effects.halation < 1 && effects.glow < 1) return;
  const step = 6;
  const mw = Math.max(2, Math.ceil(px.width / step));
  const mh = Math.max(2, Math.ceil(px.height / step));
  const halo = new Float32Array(mw * mh);
  const glow = new Float32Array(mw * mh);

  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      const sx = Math.min(px.width - 1, Math.floor(x * step));
      const sy = Math.min(px.height - 1, Math.floor(y * step));
      const l = lumaAt(px, sx, sy);
      halo[y * mw + x] = l < 0.62 ? 0 : Math.pow((l - 0.62) / 0.38, 1.6);
      glow[y * mw + x] = smoothstep(0.25, 1, l);
    }
  }
  boxBlur(halo, mw, mh, 3);
  boxBlur(glow, mw, mh, 6);

  const haloAmt = (effects.halation / 100) * 0.75;
  const glowAmt = (effects.glow / 100) * 0.45;
  const d = px.data;
  for (let y = 0; y < px.height; y++) {
    for (let x = 0; x < px.width; x++) {
      const fx = (x / px.width) * (mw - 1);
      const fy = (y / px.height) * (mh - 1);
      const h = sampleMask(halo, mw, mh, fx, fy) * haloAmt;
      const g = sampleMask(glow, mw, mh, fx, fy) * glowAmt;
      if (h <= 0.0005 && g <= 0.0005) continue;
      const i = (y * px.width + x) * 4;
      // screen blend keeps highlights from clipping to grey
      const hr = h * 255;
      const hg = h * 165;
      const hb = h * 95;
      const gr = g * 255;
      const gg = g * 250;
      const gb = g * 235;
      d[i] = 255 - ((255 - d[i]) * (255 - Math.min(255, hr + gr))) / 255;
      d[i + 1] = 255 - ((255 - d[i + 1]) * (255 - Math.min(255, hg + gg))) / 255;
      d[i + 2] = 255 - ((255 - d[i + 2]) * (255 - Math.min(255, hb + gb))) / 255;
    }
  }
}

/* --------------------------------------------------------------- overlays */

const LEAK_COLORS: Record<Effects['leakColor'], RGB> = {
  amber: [255, 168, 78],
  coral: [255, 96, 72],
  ice: [120, 190, 255],
};

function hash2(x: number, y: number, seed = 1): number {
  let h = x * 374761393 + y * 668265263 + seed * 144665;
  h = (h ^ (h >> 13)) * 1274126177;
  h = h ^ (h >> 16);
  return ((h & 0x7fffffff) / 0x7fffffff) * 2 - 1;
}

function applyOverlays(px: ImagePixels, effects: Effects) {
  const { width: w, height: h, data: d } = px;

  // light leak: a warm bloom from a top corner, like a bad seal on the back door
  if (effects.leak > 1) {
    const color = LEAK_COLORS[effects.leakColor] ?? LEAK_COLORS.amber;
    const strength = (effects.leak / 100) * 0.55;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const nx = x / w;
        const ny = y / h;
        const dist = Math.hypot(nx - 1.02, ny - 0.02);
        const falloff = Math.exp(-dist * 3.1);
        const band = 0.75 + 0.25 * Math.sin(nx * 9 + ny * 4);
        const a = falloff * strength * band;
        if (a < 0.002) continue;
        const i = (y * w + x) * 4;
        d[i] = 255 - ((255 - d[i]) * (255 - color[0] * a)) / 255;
        d[i + 1] = 255 - ((255 - d[i + 1]) * (255 - color[1] * a)) / 255;
        d[i + 2] = 255 - ((255 - d[i + 2]) * (255 - color[2] * a)) / 255;
      }
    }
  }

  // vignette
  if (effects.vignette > 1) {
    const amount = (effects.vignette / 100) * 0.85;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const nx = (x / w - 0.5) * 2;
        const ny = (y / h - 0.5) * 2;
        const r = Math.min(1.42, Math.hypot(nx, ny) / 1.414);
        const f = 1 - amount * Math.pow(r, 2.2);
        const i = (y * w + x) * 4;
        d[i] *= f;
        d[i + 1] *= f;
        d[i + 2] *= f;
      }
    }
  }

  // grain, weighted to the mid-tones so skies stay clean and shadows stay open
  if (effects.grain > 1) {
    const amt = (effects.grain / 100) * 30;
    const block = 1 + Math.round((effects.grainSize / 100) * 2.5);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const luma = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
        const weight = 0.35 + 0.65 * (1 - Math.abs(luma * 2 - 1));
        const n = hash2(Math.floor(x / block), Math.floor(y / block), 7) * amt * weight;
        d[i] += n;
        d[i + 1] += n;
        d[i + 2] += n;
      }
    }
  }

  // scratches: fine vertical lines, mostly in the darker half
  if (effects.scratches > 1) {
    const count = 1 + Math.round((effects.scratches / 100) * 3);
    for (let s = 0; s < count; s++) {
      const x0 = Math.floor((hash2(s, 11, 3) * 0.5 + 0.5) * w);
      const len = h * (0.35 + 0.65 * (hash2(s, 23, 9) * 0.5 + 0.5));
      const startY = Math.floor((hash2(s, 31, 5) * 0.5 + 0.5) * (h - len));
      const alpha = (effects.scratches / 100) * 0.22;
      const thick = Math.max(1, Math.round(w / 900));
      for (let y = startY; y < startY + len; y++) {
        const gapNoise = hash2(Math.floor(y / 14), s, 17);
        if (gapNoise > 0.72) continue;
        for (let t = 0; t < thick; t++) {
          const x = Math.min(w - 1, x0 + t);
          if (x < 0) continue;
          blendPixel(px, x, y, [255, 252, 240], alpha);
        }
      }
    }
  }

  // dust: specks, some dark, some catching the light
  if (effects.dust > 1) {
    const count = Math.round(((effects.dust / 100) * (w * h)) / 22000);
    const rad = Math.max(1, Math.round(Math.min(w, h) / 700));
    for (let i = 0; i < count; i++) {
      const x = Math.floor((hash2(i, 5, 21) * 0.5 + 0.5) * w);
      const y = Math.floor((hash2(i, 13, 29) * 0.5 + 0.5) * h);
      const dark = hash2(i, 17, 31) > 0;
      const color: RGB = dark ? [24, 20, 16] : [255, 250, 235];
      const alpha = 0.25 + 0.4 * (hash2(i, 19, 37) * 0.5 + 0.5);
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          if (dx * dx + dy * dy > rad * rad + 1) continue;
          blendPixel(px, xx, yy, color, alpha);
        }
      }
    }
  }
}

/* ----------------------------------------------------------------- frames */

export type FrameStyleInfo = { id: FrameStyle; label: string; note: string; pro?: boolean };

const FRAME_STYLES: FrameStyleInfo[] = [
  { id: 'none', label: 'Plain', note: 'No border. Just the photo.' },
  { id: 'white', label: 'White', note: 'Gallery white, generous margin.' },
  { id: 'paper', label: 'Paper', note: 'Matte print with a cream edge.' },
  { id: 'black', label: 'Black', note: 'Full-bleed black mat.' },
  { id: 'negative', label: 'Negative', note: '35mm rebate with sprockets.', pro: true },
  { id: 'specs', label: 'Specs', note: 'Prints what you shot it with.', pro: true },
];

export { FRAME_STYLES };

const PADDING: Record<FrameStyle, number> = {
  none: 0,
  white: 0.048,
  paper: 0.075,
  black: 0.052,
  negative: 0.085,
  specs: 0.048,
};

function borderColor(style: FrameStyle): RGB {
  switch (style) {
    case 'white':
      return [250, 248, 242];
    case 'paper':
      return [243, 237, 226];
    case 'black':
      return [10, 10, 10];
    case 'negative':
      return [14, 14, 15];
    case 'specs':
      return [250, 248, 242];
    default:
      return [0, 0, 0];
  }
}

function composeFrame(photo: ImagePixels, recipe: Recipe): ImagePixels {
  const style = recipe.frameStyle;
  const pad = Math.round(photo.width * PADDING[style]);
  const captionH = style === 'specs' ? Math.round(photo.height * 0.075) : 0;
  // a 35mm rebate needs taller bands than the sides, so the sprockets and the edge
  // print don't fight the photo for space
  const band = style === 'negative' ? Math.round(pad * 1.7) : pad;
  const padTop = band;
  const padBottom = band + captionH;
  if (pad === 0 && captionH === 0) {
    if (recipe.dateStamp) drawDateStamp(photo, recipe);
    return photo;
  }

  const W = photo.width + pad * 2;
  const H = photo.height + padTop + padBottom;
  const out: ImagePixels = { data: new Uint8ClampedArray(W * H * 4), width: W, height: H };
  const bg = borderColor(style);
  fillRect(out, 0, 0, W, H, bg, 1);

  if (style === 'paper') {
    // gentle paper texture: ±4 levels of low-frequency noise
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const n = hash2(Math.floor(x / 3), Math.floor(y / 3), 41) * 3.2;
        const i = (y * W + x) * 4;
        out.data[i] = bg[0] + n;
        out.data[i + 1] = bg[1] + n;
        out.data[i + 2] = bg[2] + n;
      }
    }
  }

  // blit the photo
  for (let y = 0; y < photo.height; y++) {
    for (let x = 0; x < photo.width; x++) {
      const si = (y * photo.width + x) * 4;
      const di = ((y + padTop) * W + (x + pad)) * 4;
      out.data[di] = photo.data[si];
      out.data[di + 1] = photo.data[si + 1];
      out.data[di + 2] = photo.data[si + 2];
      out.data[di + 3] = 255;
    }
  }

  if (recipe.dateStamp) drawDateStamp(out, recipe, pad, padTop, padBottom);

  if (style === 'negative') {
    drawRebate(out, pad, padTop, padBottom, W, H);
  }
  if (style === 'specs') {
    drawSpecs(out, recipe, pad, W, H, captionH);
  }
  return out;
}

function drawDateStamp(px: ImagePixels, recipe: Recipe, pad = 0, padTop = pad, padBottom = pad) {
  const scale = Math.max(2, Math.round(px.width / 170));
  const text = recipe.dateText || '';
  if (!text) return;
  const margin = Math.round(scale * 4);
  const innerW = px.width - pad * 2;
  const innerH = px.height - padTop - padBottom;
  const tw = dotTextWidth(text, scale, 1);
  const x = pad + innerW - tw - margin;
  const y = padTop + innerH - 7 * scale - margin;
  const shadowOffset = Math.max(1, Math.round(scale * 0.5));
  // a soft dark print underneath keeps the amber readable on bright sand/sky
  drawDotText(px, text, x + shadowOffset, y + shadowOffset, {
    scale,
    color: [38, 24, 12],
    alpha: 0.45,
    tracking: 1,
  });
  drawDotText(px, text, x, y, { scale, color: [236, 152, 74], alpha: 1, tracking: 1 });
}

function drawRebate(px: ImagePixels, pad: number, padTop: number, padBottom: number, W: number, H: number) {
  const holeW = Math.max(6, Math.round(pad * 0.36));
  const holeH = Math.max(4, Math.round(pad * 0.24));
  const gap = Math.round(holeW * 2.0);
  const inset = Math.round(pad * 0.5);

  // sprocket rows: one inside each band
  const rows = [Math.round(padTop * 0.26), Math.round(H - padBottom * 0.72)];
  for (const y of rows) {
    for (let x = inset; x <= W - inset - holeW; x += gap) {
      fillRect(px, x, y, holeW, holeH, [206, 202, 192], 0.85);
    }
  }

  // edge print, sitting below the bottom sprocket row
  const label = 'CADRE 400';
  const scale = Math.max(2, Math.min(4, Math.round(W / 260)));
  const textY = H - Math.round(padBottom * 0.44);
  drawDotText(px, label, inset, textY, { scale, color: [233, 150, 78], alpha: 0.95 });
  const num = `▶ ${String(12 + (Math.round(W + H) % 24)).padStart(2, '0')}`;
  const tw = dotTextWidth(num, scale, 1);
  drawDotText(px, num, W - inset - tw, textY, { scale, color: [233, 150, 78], alpha: 0.95 });
}

function drawSpecs(px: ImagePixels, recipe: Recipe, pad: number, W: number, H: number, captionH: number) {
  const availW = W - pad * 2;
  const top = H - captionH + Math.round(captionH * 0.3);
  const label = `CADRE ${new Date().getFullYear()}`;
  const line = recipe.specLine || 'CADRE · 3:4 · 26MM';

  // fit the spec line, then only print the brand label if there is room left
  const perGlyph = 6; // 5 dot columns + 1 tracking
  let scale = Math.max(2, Math.min(5, Math.floor(availW / (line.length * perGlyph + 24))));
  let labelScale = Math.max(2, Math.min(4, Math.round(scale * 0.9)));
  const labelW = dotTextWidth(label, labelScale, 1);
  const lineW = dotTextWidth(line, scale, 1);
  if (lineW + labelW + 28 > availW) labelScale = 0;

  // hairline between photo and caption
  fillRect(px, pad, H - captionH, availW, Math.max(1, Math.round(captionH / 48)), [0, 0, 0], 0.16);

  drawDotText(px, line, pad, top, { scale, color: [58, 54, 48], alpha: 0.92 });
  if (labelScale > 0) {
    drawDotText(px, label, W - pad - labelW, top, { scale: labelScale, color: [146, 138, 124], alpha: 0.95 });
  }
}

/* ------------------------------------------------------------------ public */

export function develop(photo: ImagePixels, recipe: Recipe): ImagePixels {
  const work: ImagePixels = { data: new Uint8ClampedArray(photo.data), width: photo.width, height: photo.height };
  gradeInPlace(work, recipe);
  applyBloom(work, recipe.effects);
  applyOverlays(work, recipe.effects);
  return composeFrame(work, recipe);
}

/** box-filtered downscale, used for the live preview and thumbnails */
export function resizePixels(px: ImagePixels, targetW: number, targetH: number): ImagePixels {
  const out: ImagePixels = {
    data: new Uint8ClampedArray(targetW * targetH * 4),
    width: targetW,
    height: targetH,
  };
  const sx = px.width / targetW;
  const sy = px.height / targetH;
  for (let y = 0; y < targetH; y++) {
    const y0 = Math.floor(y * sy);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    for (let x = 0; x < targetW; x++) {
      const x0 = Math.floor(x * sx);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let yy = y0; yy < y1 && yy < px.height; yy++) {
        for (let xx = x0; xx < x1 && xx < px.width; xx++) {
          const i = (yy * px.width + xx) * 4;
          r += px.data[i];
          g += px.data[i + 1];
          b += px.data[i + 2];
          n++;
        }
      }
      const o = (y * targetW + x) * 4;
      out.data[o] = r / (n || 1);
      out.data[o + 1] = g / (n || 1);
      out.data[o + 2] = b / (n || 1);
      out.data[o + 3] = 255;
    }
  }
  return out;
}

export function fitWithin(px: ImagePixels, maxEdge: number): ImagePixels {
  const long = Math.max(px.width, px.height);
  if (long <= maxEdge) return px;
  const k = maxEdge / long;
  return resizePixels(px, Math.max(1, Math.round(px.width * k)), Math.max(1, Math.round(px.height * k)));
}
