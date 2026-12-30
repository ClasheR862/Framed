import {
  FRAMING_ZOOM,
  type Framing,
  type Joint,
  type Point,
  type Rig,
  type Side,
} from './types';

/**
 * The neutral standing figure every archetype is a deviation from.
 * Authored in a 3:4 portrait frame: head high, feet near the bottom edge,
 * a little air above the head and below the feet.
 */
export const BASE_JOINTS: Record<Joint, Point> = {
  head: [0.5, 0.135],
  neck: [0.5, 0.205],
  lShoulder: [0.445, 0.238],
  rShoulder: [0.555, 0.238],
  lElbow: [0.428, 0.345],
  rElbow: [0.572, 0.345],
  lWrist: [0.418, 0.455],
  rWrist: [0.582, 0.455],
  lHip: [0.462, 0.525],
  rHip: [0.538, 0.525],
  lKnee: [0.455, 0.715],
  rKnee: [0.545, 0.715],
  lAnkle: [0.448, 0.935],
  rAnkle: [0.552, 0.935],
};

export const BASE_HEAD_R = 0.06;

/**
 * Coordinates are authored narrow because they are easy to reason about; this
 * widens the joints that carry the silhouette so a figure reads as a body at
 * 100px rather than a stick insect. Applied about the frame centre, so it
 * commutes with mirroring.
 */
const SPREAD: Partial<Record<Joint, number>> = {
  lShoulder: 1.62,
  rShoulder: 1.62,
  lHip: 1.55,
  rHip: 1.55,
  lElbow: 1.4,
  rElbow: 1.4,
  lKnee: 1.3,
  rKnee: 1.3,
  lWrist: 1.22,
  rWrist: 1.22,
  lAnkle: 1.18,
  rAnkle: 1.18,
};

/** every segment the figure draws */
export const BONES: [Joint, Joint][] = [
  ['head', 'neck'],
  ['neck', 'lShoulder'],
  ['neck', 'rShoulder'],
  ['lShoulder', 'rShoulder'],
  ['lShoulder', 'lElbow'],
  ['lElbow', 'lWrist'],
  ['rShoulder', 'rElbow'],
  ['rElbow', 'rWrist'],
  ['lShoulder', 'lHip'],
  ['rShoulder', 'rHip'],
  ['lHip', 'rHip'],
  ['lHip', 'lKnee'],
  ['lKnee', 'lAnkle'],
  ['rHip', 'rKnee'],
  ['rKnee', 'rAnkle'],
];

export type JointPatch = Partial<Record<Joint, Point>>;

/** a rig from the base figure plus whatever this pose changes */
export function makeRig(patch: JointPatch = {}, headR = BASE_HEAD_R): Rig {
  const joints = { ...BASE_JOINTS } as Record<Joint, Point>;
  (Object.keys(patch) as Joint[]).forEach((k) => {
    const p = patch[k];
    if (p) joints[k] = [p[0], p[1]];
  });
  (Object.keys(SPREAD) as Joint[]).forEach((k) => {
    const k2 = SPREAD[k] ?? 1;
    const [x, y] = joints[k];
    joints[k] = [0.5 + (x - 0.5) * k2, y];
  });
  return { joints, headR };
}

/** the joint on the other side of the body — mirroring swaps these */
export const OPPOSITE_JOINT: Record<Joint, Joint> = {
  head: 'head',
  neck: 'neck',
  lShoulder: 'rShoulder',
  rShoulder: 'lShoulder',
  lElbow: 'rElbow',
  rElbow: 'lElbow',
  lWrist: 'rWrist',
  rWrist: 'lWrist',
  lHip: 'rHip',
  rHip: 'lHip',
  lKnee: 'rKnee',
  rKnee: 'lKnee',
  lAnkle: 'rAnkle',
  rAnkle: 'lAnkle',
};

/** flip across the vertical centre line, swapping left and right limbs */
export function mirrorRig(rig: Rig): Rig {
  const joints = {} as Record<Joint, Point>;
  (Object.keys(rig.joints) as Joint[]).forEach((k) => {
    const src = rig.joints[OPPOSITE_JOINT[k]];
    joints[k] = [1 - src[0], src[1]];
  });
  return { joints, headR: rig.headR };
}

/**
 * Scale about the head so the crop grows downward and outward.
 * `close` therefore reads as a portrait; `full` leaves the figure untouched.
 */
export function frameRig(rig: Rig, framing: Framing): Rig {
  const z = FRAMING_ZOOM[framing];
  if (z === 1) return rig;
  const [px, py] = rig.joints.head;
  const joints = {} as Record<Joint, Point>;
  (Object.keys(rig.joints) as Joint[]).forEach((k) => {
    const [x, y] = rig.joints[k];
    joints[k] = [px + (x - px) * z, py + (y - py) * z];
  });
  return { joints, headR: rig.headR * Math.min(z, 1.45) };
}

/** a pose's side: `left` is the authored orientation, `right` is its mirror */
export function orientRig(rig: Rig, side: Side): Rig {
  return side === 'right' ? mirrorRig(rig) : rig;
}

/** the torso quad, drawn as one filled shape so the figure reads as a body */
export function torsoPath(joints: Record<Joint, Point>, w: number, h: number): string {
  const p = (k: Joint) => `${(joints[k][0] * w).toFixed(1)} ${(joints[k][1] * h).toFixed(1)}`;
  return `M${p('lShoulder')} L${p('rShoulder')} L${p('rHip')} L${p('lHip')} Z`;
}

/** widest span of the skeleton, used to fit a figure into a small card */
export function rigBounds(rig: Rig) {
  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  (Object.keys(rig.joints) as Joint[]).forEach((k) => {
    const [x, y] = rig.joints[k];
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  });
  return { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY };
}
