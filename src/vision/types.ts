/** Shared geometry: all rects are normalised to the viewfinder, 0..1, origin top-left. */
export type Rect = { x: number; y: number; w: number; h: number };
export type Point = { x: number; y: number };
export type AspectId = '3:4' | '4:5' | '1:1' | '9:16';

export type ImagePixels = {
  data: Uint8ClampedArray;
  width: number;
  height: number;
};

export type Cell = {
  /** mean luminance 0..1 */
  luma: number;
  /** mean chroma 0..1 */
  sat: number;
  /** sobel-ish edge energy 0..1 */
  edge: number;
  /** combined saliency 0..1 */
  weight: number;
};

export type SceneAnalysis = {
  width: number;
  height: number;
  cols: number;
  rows: number;
  cells: Cell[];
  /** estimated main-subject box in normalised coords */
  subject: Rect;
  /** confidence 0..1 that the subject box is meaningful */
  confidence: number;
  /** mean luminance of the whole frame 0..1 */
  brightness: number;
  /** suggested exposure compensation in EV, -1..1 */
  exposureHint: number;
};

export type TargetFrame = {
  /** the frame drawn on the viewfinder, normalised */
  frame: Rect;
  /** the part of the subject we want inside the frame */
  subject: Rect;
  /** suggested optical/digital zoom preset, 1 = none */
  zoom: number;
  /** 0..1 composition score of the proposal */
  score: number;
  confidence: number;
  source: 'on-device' | 'cloud';
  /** one-word rationale, shown in the scan sheet */
  idea: string;
  /**
   * The ratio this frame was composed for. A frame drawn for 4:5 is a different
   * window on the world than a 3:4 one, so guidance refuses to steer into a frame
   * whose ratio no longer matches the viewfinder (see computeGuidance).
   * Optional because targets saved by older builds do not carry it.
   */
  aspect?: AspectId;
};

export type AimDirection = 'up' | 'down' | 'left' | 'right';

export type Guidance = {
  kind: 'searching' | 'move' | 'scale' | 'zoom' | 'level' | 'ready';
  /** short imperative shown under the viewfinder */
  label: string;
  arrow: AimDirection | null;
  /** 0..1, how close you are to the shot */
  progress: number;
  /** normalised errors, useful for the debug HUD */
  error: { dx: number; dy: number; scale: number; roll: number };
  /**
   * Metres to the subject as it stands, and the distance the scanned frame wants.
   * Estimates from apparent size and an assumed adult height — null when the box is
   * too small to say anything honest.
   */
  range?: { now: number; want: number } | null;
};

export const ASPECTS: Record<AspectId, number> = {
  '3:4': 3 / 4,
  '4:5': 4 / 5,
  '1:1': 1,
  '9:16': 9 / 16,
};

export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export const clamp01 = (v: number) => clamp(v, 0, 1);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function rectCenter(r: Rect): Point {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

export function rectArea(r: Rect): number {
  return Math.max(0, r.w) * Math.max(0, r.h);
}

export function intersects(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** moves + optionally resizes a rect so it stays fully inside 0..1 */
export function constrainRect(r: Rect): Rect {
  const w = Math.min(1, Math.max(0.08, r.w));
  const h = Math.min(1, Math.max(0.08, r.h));
  return { x: clamp(r.x, 0, 1 - w), y: clamp(r.y, 0, 1 - h), w, h };
}
