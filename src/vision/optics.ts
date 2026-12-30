/**
 * Turning apparent size into metres.
 *
 * A phone cannot measure depth, but it does not have to: if you know how tall the
 * thing is, how much of the frame it fills tells you how far away it is. That is the
 * same trick a photographer uses holding up a thumb, and it is honest as long as we
 * say "about" — one prior (an adult, 1.7 m) and one approximate field of view.
 *
 * pinhole: a subject of height H at distance D fills  h = H·z / (2·D·tan(θ/2))
 * so                               D = H·z / (2·h·tan(θ/2))
 * with θ the vertical field of view and z the zoom factor (which narrows θ).
 */
export const OPTICS = {
  /** vertical field of view of a typical phone main camera, degrees */
  vfovDeg: 50,
  horizontalFovDeg: 70,
} as const;

/** what we assume the subject is, in metres — an adult standing */
export const ASSUMED_SUBJECT_HEIGHT_M = 1.7;

const toRad = (deg: number) => (deg * Math.PI) / 180;
const tanHalf = (deg: number) => Math.tan(toRad(deg) / 2);

/** below this the box is too small to say anything useful */
const MIN_USABLE_HEIGHT = 0.05;
export const NEAREST_M = 0.3;
export const FURTHEST_M = 40;

export type DistanceOptions = {
  /** zoom factor in use, 1 = none */
  zoom?: number;
  /** real-world height of the subject, metres */
  realHeightM?: number;
  vfovDeg?: number;
};

/**
 * Metres from the lens to a subject that fills `normalisedHeight` of the frame
 * (0..1, measured against the viewfinder's height). Returns null when the box is
 * too small or the input is nonsense — a wrong number is worse than no number.
 */
export function distanceFromHeight(normalisedHeight: number, opts: DistanceOptions = {}): number | null {
  const { zoom = 1, realHeightM = ASSUMED_SUBJECT_HEIGHT_M, vfovDeg = OPTICS.vfovDeg } = opts;
  if (!Number.isFinite(normalisedHeight) || normalisedHeight < MIN_USABLE_HEIGHT) return null;
  if (!Number.isFinite(zoom) || zoom <= 0) return null;
  if (!Number.isFinite(realHeightM) || realHeightM <= 0) return null;
  const d = (realHeightM * zoom) / (2 * normalisedHeight * tanHalf(vfovDeg));
  if (!Number.isFinite(d)) return null;
  return Math.min(FURTHEST_M, Math.max(NEAREST_M, d));
}

/** the inverse: how much of the frame a subject should fill from a given distance */
export function heightFromDistance(distanceM: number, opts: DistanceOptions = {}): number | null {
  const { zoom = 1, realHeightM = ASSUMED_SUBJECT_HEIGHT_M, vfovDeg = OPTICS.vfovDeg } = opts;
  if (!Number.isFinite(distanceM) || distanceM <= 0) return null;
  if (!Number.isFinite(zoom) || zoom <= 0) return null;
  const h = (realHeightM * zoom) / (2 * distanceM * tanHalf(vfovDeg));
  if (!Number.isFinite(h)) return null;
  return Math.min(1, Math.max(0.01, h));
}

/** "≈2.4 m", "≈80 cm", "≈12 m" — short enough for the viewfinder readout */
export function formatDistance(metres: number): string {
  if (!Number.isFinite(metres) || metres <= 0) return '';
  if (metres < 1) return `${Math.round(metres * 100)} cm`;
  if (metres < 10) return `${metres.toFixed(1)} m`;
  return `${Math.round(metres)} m`;
}

/**
 * A distance you can act on: only quoted when it is close enough to the truth to be
 * worth saying out loud. Below ~25 cm or beyond ~9 m the estimate is dominated by
 * the assumption, so we stay quiet instead of inventing precision.
 */
export function speakableGap(metres: number): string | null {
  if (!Number.isFinite(metres)) return null;
  if (metres < 0.25 || metres > 9) return null;
  return formatDistance(metres);
}
