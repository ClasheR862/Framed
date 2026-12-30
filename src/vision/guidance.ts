import type { AspectId, Rect, SceneAnalysis, TargetFrame, AimDirection, Guidance } from './types';
import { clamp01, rectCenter } from './types';
import { distanceFromHeight, speakableGap } from './optics';

/**
 * Guidance maths.
 *
 * Convention (and this is the bit that makes or breaks the feel):
 * the frame is a window fixed on screen. What moves is the world. To bring something
 * that currently appears *below* the window up into it, you point the camera DOWN.
 * So the direction we tell the user to move the phone is the direction from the frame
 * towards the content that has to come into it.
 */
export const TOLERANCE = {
  /** normalised position error that still counts as "lined up" */
  position: 0.04,
  /** relative size error that still counts as "the right distance" */
  scale: 0.16,
  /** degrees of roll that still counts as level */
  roll: 1.5,
};

export type GuidanceInput = {
  target: TargetFrame | null;
  /** tracked subject box in viewfinder space, null while we have no lock */
  tracked: Rect | null;
  /** hole/roll angle in degrees, negative = tilted left */
  roll: number;
  /** current zoom factor and the one the scan asked for */
  zoom: number;
  targetZoom: number;
  /** the ratio the viewfinder is set to right now */
  targetAspect: AspectId;
  /** true while the scan request is in flight */
  scanning?: boolean;
};

export function computeGuidance(input: GuidanceInput): Guidance {
  const { target, tracked, roll, zoom, targetZoom, targetAspect, scanning } = input;

  if (scanning) {
    return {
      kind: 'searching',
      label: 'Reading the scene',
      arrow: null,
      progress: 0,
      error: { dx: 0, dy: 0, scale: 0, roll },
    };
  }
  if (!target) {
    return {
      kind: 'searching',
      label: 'Tap ✦ to find the frame',
      arrow: null,
      progress: 0,
      error: { dx: 0, dy: 0, scale: 0, roll },
    };
  }
  if (!tracked) {
    return {
      kind: 'searching',
      label: 'Hold on your subject',
      arrow: null,
      progress: 0.1,
      error: { dx: 0, dy: 0, scale: 0, roll },
    };
  }

  // A frame composed for one ratio is not the frame you are looking at through
  // another: the yellow box would be the wrong shape and the crop would not hold
  // what you were told it would hold. Ask for a fresh scan rather than nudging
  // the user into a frame that no longer exists.
  if (target.aspect && target.aspect !== targetAspect) {
    return {
      kind: 'searching',
      label: `Frame was ${target.aspect} — scan again`,
      arrow: null,
      progress: 0,
      error: { dx: 0, dy: 0, scale: 0, roll },
      range: null,
    };
  }

  const frameCentre = rectCenter(target.frame);
  const subjectCentre = rectCenter(tracked);

  const dx = subjectCentre.x - frameCentre.x;
  const dy = subjectCentre.y - frameCentre.y;

  const targetSize = target.subject.w || 0.4;
  const scaleError = tracked.w / targetSize - 1;

  const zoomError = targetZoom / Math.max(0.5, zoom);
  const needsZoom = zoomError >= 1.45;

  const positionError = Math.hypot(dx, dy);
  const rollError = Math.abs(roll);

  const progress = clamp01(
    1 -
      Math.min(1, positionError / 0.28) * 0.55 -
      Math.min(1, Math.abs(scaleError) / 0.7) * 0.2 -
      Math.min(1, rollError / 12) * 0.15,
  );

  const arrowOf = (vx: number, vy: number): AimDirection => {
    if (Math.abs(vx) > Math.abs(vy)) return vx > 0 ? 'right' : 'left';
    return vy > 0 ? 'down' : 'up';
  };
  const wordOf = (d: AimDirection) =>
    d === 'up' ? 'up' : d === 'down' ? 'down' : d === 'left' ? 'left' : 'right';

  // how far away the subject is, and how far away the frame wants it
  const nowM = distanceFromHeight(tracked.h, { zoom });
  const wantM = distanceFromHeight(target.subject.h, { zoom: targetZoom });
  const range = nowM !== null && wantM !== null ? { now: nowM, want: wantM } : null;

  const nearEnough = positionError <= TOLERANCE.position;
  const sizeOk = Math.abs(scaleError) <= TOLERANCE.scale;
  const levelOk = rollError <= TOLERANCE.roll;

  const base = { progress, error: { dx, dy, scale: scaleError, roll }, range };

  if (nearEnough && sizeOk && levelOk) {
    return { ...base, kind: 'ready', label: 'Hold it there', arrow: null, progress: 1 };
  }
  if (needsZoom && positionError <= 0.18) {
    return { ...base, kind: 'zoom', label: `Zoom ${formatZoom(targetZoom)}`, arrow: null };
  }
  if (!sizeOk && positionError <= 0.12) {
    // say how far, when the estimate is worth trusting
    const gap = range ? speakableGap(Math.abs(range.want - range.now)) : null;
    const verb = scaleError > 0 ? 'Step back' : 'Move closer';
    return {
      ...base,
      kind: 'scale',
      label: gap ? `${verb} ≈${gap}` : verb,
      arrow: null,
    };
  }
  if (!levelOk && nearEnough) {
    return {
      ...base,
      kind: 'level',
      label: roll < 0 ? 'Level it — rotate right' : 'Level it — rotate left',
      arrow: null,
    };
  }

  const dir = arrowOf(dx, dy);
  return { ...base, kind: 'move', label: `Move your phone ${wordOf(dir)}`, arrow: dir };
}

export function formatZoom(z: number): string {
  return Number.isInteger(z) ? `${z}x` : `${z.toFixed(1)}x`;
}

/** rough "how aligned" flag used by the shutter ring */
export function isAligned(g: Guidance): boolean {
  return g.kind === 'ready';
}

/**
 * Maps the scan proposal onto a tracked subject so the frame travels with the scene
 * once the user starts moving the phone.
 */
export function trackFrame(target: TargetFrame, tracked: Rect | null): Rect {
  if (!tracked) return target.frame;
  const scale = Math.max(0.35, tracked.w / Math.max(1e-6, target.subject.w));
  const w = target.frame.w * scale;
  const h = target.frame.h * scale;
  const centre = rectCenter(target.frame);
  const subjectCentre = rectCenter(tracked);
  return {
    x: subjectCentre.x - (centre.x - target.frame.x) * scale,
    y: subjectCentre.y - (centre.y - target.frame.y) * scale,
    w,
    h,
  };
}

export function summarizeScene(analysis: SceneAnalysis): string {
  const b = analysis.brightness;
  if (b < 0.3) return 'Low light';
  if (b > 0.78) return 'Bright';
  return 'Balanced';
}
