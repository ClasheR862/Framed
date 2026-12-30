import type { AspectId, Rect, SceneAnalysis, TargetFrame } from './types';
import { ASPECTS, clamp01, rectCenter } from './types';

/**
 * Composition engine: turns a subject estimate into *a frame worth taking*.
 *
 * This is where the product actually lives, so the scoring is explicit:
 *  - the subject should sit on a rule-of-thirds intersection (or dead centre for
 *    symmetrical scenes),
 *  - it should have headroom above it inside the frame,
 *  - it should fill a healthy share of the frame (not a speck in the middle),
 *  - the frame must stay inside the viewfinder so the guidance can actually get you there,
 *  - bigger frames win ties, because cropping less means a sharper photo.
 */

type Anchor = { x: number; y: number; name: string; bias?: number };

const ANCHORS: Anchor[] = [
  { x: 1 / 3, y: 1 / 3, name: 'left third' },
  { x: 2 / 3, y: 1 / 3, name: 'right third' },
  { x: 1 / 3, y: 2 / 3, name: 'left third' },
  { x: 2 / 3, y: 2 / 3, name: 'right third' },
  { x: 0.5, y: 0.5, name: 'centre', bias: 0.02 },
];

export type ProposeOptions = {
  aspect: AspectId;
  /** viewfinder aspect ratio, width / height */
  viewportAspect: number;
  /** how much of the frame the subject should ideally cover */
  idealFill?: number;
  /** when the user drew their own frame we simply honour it */
  lockSubject?: Rect;
};

export function proposeFrame(analysis: SceneAnalysis, opts: ProposeOptions): TargetFrame {
  const aspect = ASPECTS[opts.aspect];
  const viewportAspect = opts.viewportAspect || 0.75;
  const subject = opts.lockSubject ?? analysis.subject;
  const idealFill = opts.idealFill ?? 0.42;

  const targetAspectNorm = aspect / viewportAspect; // w/h in normalised space
  const subj = rectCenter(subject);

  let best: { frame: Rect; score: number; anchor: Anchor } | null = null;

  // frame height candidates: from "just around the subject" to "most of the viewport"
  for (let h = 0.34; h <= 0.98; h += 0.04) {
    const w = Math.min(1, h * targetAspectNorm);
    if (w < 0.18) continue;
    for (const anchor of ANCHORS) {
      // place the subject so that it lands on the anchor, keeping the frame on screen
      let x = subj.x - anchor.x * w;
      let y = subj.y - anchor.y * h;
      // clamp inside the viewfinder, note the penalty so off-centre anchors degrade gracefully
      const clampedX = Math.min(Math.max(0, x), 1 - w);
      const clampedY = Math.min(Math.max(0, y), 1 - h);
      const shift = Math.abs(clampedX - x) + Math.abs(clampedY - y);
      x = clampedX;
      y = clampedY;
      const frame: Rect = { x, y, w, h };

      const fill = (subject.w * subject.h) / (w * h);
      const fillScore = 1 - Math.min(1, Math.abs(fill - idealFill) / 0.55);

      // headroom: gap between the top of the subject and the top of the frame
      const headroom = subj.y - y;
      const headroomScore =
        headroom >= 0.04 && headroom <= h * 0.45
          ? 1
          : Math.max(0, 1 - Math.abs(headroom - h * 0.22) / (h * 0.5));

      // is the subject actually inside the frame?
      const insideX = Math.min(subject.x + subject.w, x + w) - Math.max(subject.x, x);
      const insideY = Math.min(subject.y + subject.h, y + h) - Math.max(subject.y, y);
      const inside = Math.max(0, Math.min(1, (insideX * insideY) / (subject.w * subject.h)));

      // prefer frames that use more of the sensor
      const sizeScore = clamp01((w * 0.55 + h * 0.45 - 0.3) / 0.6);
      const centreCost = 1 - Math.min(1, (Math.abs(subj.x - anchor.x) + Math.abs(subj.y - anchor.y)) * 1.4);

      const score =
        0.26 * inside +
        0.22 * fillScore +
        0.18 * headroomScore +
        0.16 * sizeScore +
        0.12 * centreCost +
        0.06 * (anchor.bias ?? 1) -
        0.3 * shift;

      if (!best || score > best.score) best = { frame, score, anchor };
    }
  }

  const frame = best?.frame ?? { x: 0.22, y: 0.18, w: 0.56, h: 0.56 * (1 / targetAspectNorm) };
  const anchor = best?.anchor ?? ANCHORS[4];

  // suggest an optical/digital zoom when the chosen frame occupies a small slice of the sensor
  const fillFactor = Math.max(frame.w, frame.h);
  let zoom = 1;
  if (fillFactor < 0.72) {
    const desired = 1 / fillFactor;
    if (desired >= 1.35) zoom = [1, 2, 3, 5].reduce((a, b) => (Math.abs(b - desired) < Math.abs(a - desired) ? b : a), 1);
  }

  const idea =
    anchor.name === 'centre'
      ? 'Centred and quiet'
      : fillFactor < 0.55
        ? `Tighter on the subject, ${anchor.name}`
        : `Room to breathe, ${anchor.name}`;

  return {
    frame,
    subject,
    zoom,
    score: clamp01(best?.score ?? 0.4),
    confidence: clamp01(0.35 * analysis.confidence + 0.65 * clamp01(best?.score ?? 0.4)),
    source: 'on-device',
    idea,
    aspect: opts.aspect,
  };
}
