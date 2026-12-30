/**
 * Pose library types — the vocabulary the whole feature is built on.
 *
 * A "pose" in Cadre is never a stock photo of a stranger: it is a skeleton you
 * line your body up with, a crop, a side and a camera height, plus three cues.
 * Those four axes are what the library multiplies, so every card you tap gives
 * you a different overlay in the viewfinder.
 */

/** the fourteen joints we track; the figure is drawn from these alone */
export type Joint =
  | 'head'
  | 'neck'
  | 'lShoulder'
  | 'rShoulder'
  | 'lElbow'
  | 'rElbow'
  | 'lWrist'
  | 'rWrist'
  | 'lHip'
  | 'rHip'
  | 'lKnee'
  | 'rKnee'
  | 'lAnkle'
  | 'rAnkle';

/** x,y normalised to the capture frame: 0,0 top-left → 1,1 bottom-right */
export type Point = [number, number];

export type Rig = {
  joints: Record<Joint, Point>;
  /** head radius as a fraction of frame width */
  headR: number;
};

export type Framing = 'full' | 'three-quarter' | 'half' | 'close';
export type Side = 'left' | 'right';
export type Angle = 'eye' | 'low' | 'high';

export type Mood = 'editorial' | 'street' | 'playful' | 'cinematic' | 'gentle' | 'athletic' | 'candid';

export type Setting =
  | 'wall'
  | 'street'
  | 'studio'
  | 'beach'
  | 'cafe'
  | 'night'
  | 'garden'
  | 'stairs'
  | 'rooftop'
  | 'window'
  | 'field'
  | 'pool';

export type Pose = {
  id: string;
  /** full name used on cards and in search results */
  name: string;
  /** archetype + variant only — used in the thin camera bar */
  short: string;
  archetypeId: string;
  variantId: string;
  variantLabel: string;
  mood: Mood;
  settings: Setting[];
  angle: Angle;
  framing: Framing;
  side: Side;
  /** already mirrored and already cropped — ready to draw */
  rig: Rig;
  /** 3–4 short imperative steps; the last one is always the camera height */
  cues: string[];
  /** extra search words (aliases) beyond name + mood + setting */
  keywords: string[];
};

export const FRAMINGS: Framing[] = ['full', 'three-quarter', 'half', 'close'];

/** shown on cards and next to the pose name */
export const FRAMING_LABEL: Record<Framing, string> = {
  full: 'Full body',
  'three-quarter': 'Three-quarter',
  half: 'Half body',
  close: 'Close-up',
};

/** the short suffix appended to a pose name */
export const FRAMING_SHORT: Record<Framing, string> = {
  full: 'Full',
  'three-quarter': '3/4',
  half: 'Half',
  close: 'Close',
};

/**
 * How much each crop scales the skeleton. The pivot is the head, so a close-up
 * keeps the face where you aimed it and pushes the body out of the bottom of
 * the frame — the way you would actually step in.
 */
export const FRAMING_ZOOM: Record<Framing, number> = {
  full: 1,
  'three-quarter': 1.24,
  half: 1.52,
  close: 1.98,
};

/** the one line that teaches the crop itself */
export const FRAMING_CUE: Record<Framing, string> = {
  full: 'Fit the whole body in, feet just inside the frame',
  'three-quarter': 'Crop around mid-thigh, air above the head',
  half: 'Crop at the waist, shoulders nearly fill the width',
  close: 'Step in tight — eyes on the top third',
};

export const ANGLE_CUE: Record<Angle, string> = {
  eye: 'Hold the phone at eye level',
  low: 'Crouch, tilt the phone up a little',
  high: 'Raise the phone, tilt it down a little',
};

export const MOODS: { id: Mood; label: string }[] = [
  { id: 'editorial', label: 'Editorial' },
  { id: 'street', label: 'Street' },
  { id: 'playful', label: 'Playful' },
  { id: 'cinematic', label: 'Cinematic' },
  { id: 'gentle', label: 'Gentle' },
  { id: 'athletic', label: 'Athletic' },
  { id: 'candid', label: 'Candid' },
];

export const ALL_JOINTS: Joint[] = [
  'head',
  'neck',
  'lShoulder',
  'rShoulder',
  'lElbow',
  'rElbow',
  'lWrist',
  'rWrist',
  'lHip',
  'rHip',
  'lKnee',
  'rKnee',
  'lAnkle',
  'rAnkle',
];
