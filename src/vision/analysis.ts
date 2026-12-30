import type { Cell, ImagePixels, SceneAnalysis, Rect } from './types';
import { clamp01 } from './types';

/**
 * On-device scene analysis, no ML dependency.
 *
 * We downsample the frame to a coarse grid and score every cell for "this is probably
 * what the photo is about": local edge energy, colourfulness, and distance from the
 * edges of the frame. Flat, bright, smooth regions in the top half (sky, ceilings,
 * blown highlights) are penalised so a scan of a beach doesn't propose a frame full of
 * sky. The highest-scoring connected blob becomes the subject box.
 *
 * This is deliberately cheap (a 40x30 grid regardless of input size) so it can run on
 * every analysis snapshot without a GPU, and it is deterministic, which makes it
 * testable on the JVM-less side of the world.
 */

const GRID_COLS = 40;
const GRID_ROWS = 30;
const CELLS = GRID_COLS * GRID_ROWS;

// Scratch buffers, reused across calls. analyzeFrame is called on a timer from a
// single screen, never re-entrantly, so there is no cross-talk; this keeps the
// tracking loop from allocating ~24 KB every snapshot.
const scratchLuma = new Float32Array(CELLS);
const scratchSat = new Float32Array(CELLS);
const scratchEdge = new Float32Array(CELLS);
const scratchVisited = new Uint8Array(CELLS);
/** 256-bucket histogram, so the p85 cut needs no sorted copy of the weights */
const scratchHist = new Uint32Array(257);

export function analyzeFrame(img: ImagePixels): SceneAnalysis {
  const cols = GRID_COLS;
  const rows = GRID_ROWS;
  const cw = img.width / cols;
  const ch = img.height / rows;

  // 1. coarse luma + chroma per cell
  const luma = scratchLuma;
  const sat = scratchSat;
  for (let ry = 0; ry < rows; ry++) {
    for (let rx = 0; rx < cols; rx++) {
      const x0 = Math.floor(rx * cw);
      const x1 = Math.min(img.width, Math.floor((rx + 1) * cw));
      const y0 = Math.floor(ry * ch);
      const y1 = Math.min(img.height, Math.floor((ry + 1) * ch));
      let sum = 0;
      let chroma = 0;
      let n = 0;
      const stepX = Math.max(1, Math.floor((x1 - x0) / 4));
      const stepY = Math.max(1, Math.floor((y1 - y0) / 4));
      for (let y = y0; y < y1; y += stepY) {
        for (let x = x0; x < x1; x += stepX) {
          const i = (y * img.width + x) * 4;
          const r = img.data[i] / 255;
          const g = img.data[i + 1] / 255;
          const b = img.data[i + 2] / 255;
          sum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          chroma += max - min;
          n++;
        }
      }
      const idx = ry * cols + rx;
      luma[idx] = n ? sum / n : 0;
      sat[idx] = n ? chroma / n : 0;
    }
  }

  // 2. edge energy (sobel on the coarse luma grid). Every cell is scored, with the
  // sample coordinates clamped at the border: skipping the border ring left ~11% of
  // the frame permanently "flat", so a subject standing at the edge of a landscape
  // was penalised precisely because it sat at the edge.
  const edge = scratchEdge;
  let edgeMax = 0;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const at = (dx: number, dy: number) => {
        const sx = x + dx < 0 ? 0 : x + dx > cols - 1 ? cols - 1 : x + dx;
        const sy = y + dy < 0 ? 0 : y + dy > rows - 1 ? rows - 1 : y + dy;
        return luma[sy * cols + sx];
      };
      const gx =
        -at(-1, -1) - 2 * at(-1, 0) - at(-1, 1) + at(1, -1) + 2 * at(1, 0) + at(1, 1);
      const gy =
        -at(-1, -1) - 2 * at(0, -1) - at(1, -1) + at(-1, 1) + 2 * at(0, 1) + at(1, 1);
      const e = Math.sqrt(gx * gx + gy * gy);
      edge[y * cols + x] = e;
      if (e > edgeMax) edgeMax = e;
    }
  }
  if (edgeMax > 0) for (let i = 0; i < edge.length; i++) edge[i] /= edgeMax;

  // 3. saliency weights
  const cells: Cell[] = new Array(cols * rows);
  let brightSum = 0;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      const nx = (x + 0.5) / cols;
      const ny = (y + 0.5) / rows;
      // centre bias: 1 at the middle, ~0 at the corners
      const cx = 1 - Math.abs(nx - 0.5) * 2;
      const cy = 1 - Math.abs(ny - 0.45) * 2;
      const centreBias = clamp01(0.55 * cx + 0.45 * cy);
      // sky / blown-flat penalty: bright, flat and in the upper half
      const flat = 1 - clamp01(edge[i] * 6);
      const skyish = clamp01((luma[i] - 0.62) * 2.4) * flat * clamp01(1.25 - ny);
      const chroma = clamp01(sat[i] * 3.2);
      let w = 0.46 * edge[i] + 0.26 * chroma + 0.2 * centreBias + 0.08 * (1 - flat);
      w *= 1 - 0.85 * skyish;
      cells[i] = { luma: luma[i], sat: sat[i], edge: edge[i], weight: clamp01(w) };
      brightSum += luma[i];
    }
  }

  const brightness = brightSum / cells.length;

  // 4. dominant connected blob above an adaptive threshold
  scratchHist.fill(0);
  for (let i = 0; i < cells.length; i++) scratchHist[Math.min(255, (cells[i].weight * 255) | 0)]++;
  const cut = Math.floor(cells.length * 0.85);
  let seen = 0;
  let p85 = 0.5;
  for (let b = 0; b < 256; b++) {
    seen += scratchHist[b];
    if (seen >= cut) {
      p85 = (b + 0.5) / 255;
      break;
    }
  }
  const threshold = Math.max(0.22, Math.min(0.62, p85));
  const visited = scratchVisited;
  visited.fill(0);
  let best: { sum: number; x0: number; y0: number; x1: number; y1: number } | null = null;

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const start = y * cols + x;
      if (visited[start] || cells[start].weight < threshold) continue;
      // flood fill (4-neighbour, iterative)
      const stack = [start];
      visited[start] = 1;
      let sum = 0;
      let x0 = x;
      let x1 = x;
      let y0 = y;
      let y1 = y;
      while (stack.length) {
        const cur = stack.pop()!;
        const cx = cur % cols;
        const cy = (cur - cx) / cols;
        sum += cells[cur].weight;
        if (cx < x0) x0 = cx;
        if (cx > x1) x1 = cx;
        if (cy < y0) y0 = cy;
        if (cy > y1) y1 = cy;
        const neighbours = [
          cx > 0 ? cur - 1 : -1,
          cx < cols - 1 ? cur + 1 : -1,
          cy > 0 ? cur - cols : -1,
          cy < rows - 1 ? cur + cols : -1,
        ];
        for (const n of neighbours) {
          if (n < 0 || visited[n] || cells[n].weight < threshold) continue;
          visited[n] = 1;
          stack.push(n);
        }
      }
      // prefer blobs with more weight, and slightly prefer centred blobs
      const bcx = (x0 + x1) / 2 / cols;
      const bcy = (y0 + y1) / 2 / rows;
      const centre = 1 - (Math.abs(bcx - 0.5) + Math.abs(bcy - 0.45)) * 0.8;
      const score = sum * (0.7 + 0.3 * clamp01(centre));
      if (!best || score > best.sum) best = { sum: score, x0, y0, x1, y1 };
    }
  }

  let subject: Rect = { x: 0.28, y: 0.28, w: 0.44, h: 0.44 };
  let confidence = 0.25;
  if (best) {
    const pad = 0.6; // grow the blob by ~half a cell on each side
    const x0 = Math.max(0, best.x0 - pad) / cols;
    const y0 = Math.max(0, best.y0 - pad) / rows;
    const x1 = Math.min(cols, best.x1 + 1 + pad) / cols;
    const y1 = Math.min(rows, best.y1 + 1 + pad) / rows;
    subject = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    const area = subject.w * subject.h;
    confidence = clamp01(0.35 + best.sum / (cols * rows) * 6 + Math.min(0.25, area));
  }

  const exposureHint = brightness < 0.34 ? clamp01((0.34 - brightness) * 2) : brightness > 0.74 ? -clamp01((brightness - 0.74) * 2) : 0;

  return {
    width: img.width,
    height: img.height,
    cols,
    rows,
    cells,
    subject,
    confidence,
    brightness,
    exposureHint,
  };
}

/** mean luminance of an arbitrary rect, used by the exposure hint */
export function meanLumaInRect(analysis: SceneAnalysis, rect: Rect): number {
  const { cols, rows, cells } = analysis;
  const x0 = Math.floor(rect.x * cols);
  const x1 = Math.ceil((rect.x + rect.w) * cols);
  const y0 = Math.floor(rect.y * rows);
  const y1 = Math.ceil((rect.y + rect.h) * rows);
  let sum = 0;
  let n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      sum += cells[y * cols + x].luma;
      n++;
    }
  }
  return n ? sum / n : 0;
}
