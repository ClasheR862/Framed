import {
  ANGLE_CUE,
  FRAMING_CUE,
  FRAMING_SHORT,
  FRAMINGS,
  type Angle,
  type Framing,
  type Mood,
  type Pose,
  type Setting,
  type Side,
} from './types';
import { frameRig, makeRig, orientRig, type JointPatch } from './rigs';

/**
 * The library is built, not hand-listed: 28 body archetypes, each with one or
 * two arm/leg variants, times the sides it can face, times the crops that suit
 * it. That gives a few hundred distinct overlays from a readable source, and it
 * means adding a pose is six lines of coordinates rather than a new screen.
 */

type Variant = {
  id: string;
  /** omitted on the primary variant so it does not get a "· Default" suffix */
  label?: string;
  /** what the body does, in two cues */
  cues: [string, string];
  joints?: JointPatch;
  headR?: number;
};

type Archetype = {
  id: string;
  name: string;
  mood: Mood;
  settings: Setting[];
  angle: Angle;
  /** true when the mirror is a genuinely different pose (asymmetric bodies) */
  mirror: boolean;
  framings: Framing[];
  keywords: string[];
  variants: Variant[];
};

const STANDING: Framing[] = FRAMINGS;
const CROPPED: Framing[] = ['full', 'three-quarter', 'half'];
const SEATED: Framing[] = ['full', 'three-quarter', 'half'];

export const ARCHETYPES: Archetype[] = [
  {
    id: 'stand',
    name: 'Just Standing',
    mood: 'editorial',
    settings: ['street', 'studio', 'wall'],
    angle: 'eye',
    mirror: false,
    framings: STANDING,
    keywords: ['basic', 'plain', 'neutral', 'start', 'easy'],
    variants: [{ id: 'relaxed', cues: ['Weight on your back foot, arms loose', 'Turn your chest a few degrees off the lens'] }],
  },
  {
    id: 'hands-hips',
    name: 'Hands on Hips',
    mood: 'editorial',
    settings: ['street', 'studio', 'rooftop'],
    angle: 'eye',
    mirror: false,
    framings: STANDING,
    keywords: ['akimbo', 'power', 'confident', 'boss', 'triangle'],
    variants: [
      { id: 'wide', cues: ['Elbows wide, knuckles on hip bones', 'Push one hip out and settle into it'], joints: { lElbow: [0.355, 0.335], rElbow: [0.645, 0.335], lWrist: [0.455, 0.515], rWrist: [0.545, 0.515] } },
      { id: 'in', label: 'Elbows In', cues: ['Elbows tucked, thumbs hooked in your belt', 'Roll your shoulders back and down'], joints: { lElbow: [0.395, 0.335], rElbow: [0.605, 0.335], lWrist: [0.458, 0.512], rWrist: [0.542, 0.512] } },
    ],
  },
  {
    id: 'arms-crossed',
    name: 'Arms Crossed',
    mood: 'street',
    settings: ['wall', 'street', 'studio'],
    angle: 'eye',
    mirror: false,
    framings: STANDING,
    keywords: ['folded', 'closed', 'serious', 'editorial'],
    variants: [
      { id: 'low', cues: ['Cross your wrists, rest them on your ribs', 'Drop your chin a touch and look through'], joints: { lElbow: [0.4, 0.35], rElbow: [0.6, 0.35], lWrist: [0.565, 0.395], rWrist: [0.435, 0.415] } },
      { id: 'high', label: 'High Cross', cues: ['Cross high, near your collarbone', 'Fingers relaxed, not gripping'], joints: { lElbow: [0.395, 0.325], rElbow: [0.605, 0.325], lWrist: [0.565, 0.3], rWrist: [0.435, 0.32] } },
    ],
  },
  {
    id: 'pockets',
    name: 'Hands in Pockets',
    mood: 'candid',
    settings: ['street', 'wall', 'cafe'],
    angle: 'eye',
    mirror: false,
    framings: STANDING,
    keywords: ['jeans', 'casual', 'cool', 'waiting'],
    variants: [
      { id: 'both', cues: ['Both hands in, thumbs out', 'Relax your arms against your body'], joints: { lElbow: [0.438, 0.355], rElbow: [0.562, 0.355], lWrist: [0.468, 0.505], rWrist: [0.532, 0.505] } },
      { id: 'one', label: 'One Hand', cues: ['One hand in, the other hangs loose', 'Shoulders level, no slouching'], joints: { lElbow: [0.438, 0.355], lWrist: [0.468, 0.505] } },
    ],
  },
  {
    id: 'lean-wall',
    name: 'Leaning on a Wall',
    mood: 'street',
    settings: ['wall', 'street', 'cafe'],
    angle: 'eye',
    mirror: true,
    framings: STANDING,
    keywords: ['wall', 'lean', 'cool', 'corner'],
    variants: [
      { id: 'shoulder', cues: ['Shoulder blade on the wall, hips off it', 'Let the near arm hang, far hand on thigh'], joints: { head: [0.4, 0.14], neck: [0.412, 0.208], lShoulder: [0.362, 0.242], rShoulder: [0.452, 0.232], lElbow: [0.352, 0.348], lWrist: [0.372, 0.452], rElbow: [0.485, 0.34], rWrist: [0.545, 0.4], lHip: [0.505, 0.522], rHip: [0.588, 0.528], lKnee: [0.535, 0.712], lAnkle: [0.525, 0.932], rKnee: [0.635, 0.7], rAnkle: [0.545, 0.875] } },
      { id: 'ankle', label: 'Ankle Cross', cues: ['Cross the far ankle over the near one', 'Keep that crossed knee soft'], joints: { head: [0.4, 0.14], neck: [0.412, 0.208], lShoulder: [0.362, 0.242], rShoulder: [0.452, 0.232], lElbow: [0.352, 0.348], lWrist: [0.372, 0.452], rElbow: [0.485, 0.34], rWrist: [0.545, 0.4], lHip: [0.505, 0.522], rHip: [0.588, 0.528], lKnee: [0.535, 0.712], lAnkle: [0.525, 0.932], rKnee: [0.61, 0.715], rAnkle: [0.53, 0.9] } },
    ],
  },
  {
    id: 'stride',
    name: 'Mid-Stride',
    mood: 'candid',
    settings: ['street', 'rooftop', 'field'],
    angle: 'eye',
    mirror: true,
    framings: STANDING,
    keywords: ['walking', 'walk', 'moving', 'crossing', 'motion'],
    variants: [
      { id: 'swing', cues: ['Step as if you are crossing a street', 'Let the arms swing opposite the legs'], joints: { lKnee: [0.435, 0.705], lAnkle: [0.385, 0.932], rKnee: [0.575, 0.715], rAnkle: [0.645, 0.925], lElbow: [0.425, 0.34], lWrist: [0.405, 0.415], rElbow: [0.6, 0.35], rWrist: [0.65, 0.44] } },
      { id: 'back', label: 'Hands Back', cues: ['Walk with your hands clasped behind you', 'Chest open, gaze level'], joints: { lKnee: [0.435, 0.705], lAnkle: [0.385, 0.932], rKnee: [0.575, 0.715], rAnkle: [0.645, 0.925], lElbow: [0.4, 0.36], lWrist: [0.37, 0.45], rElbow: [0.62, 0.36], rWrist: [0.66, 0.46] } },
    ],
  },
  {
    id: 'contrapposto',
    name: 'Weight on One Leg',
    mood: 'editorial',
    settings: ['studio', 'street', 'window'],
    angle: 'eye',
    mirror: true,
    framings: STANDING,
    keywords: ['contrapposto', 's curve', 'curve', 'model', 'hip'],
    variants: [
      { id: 'hip', cues: ['Weight on the far leg, near knee turns in', 'Let the hips tilt and shoulders counter'], joints: { head: [0.487, 0.133], lShoulder: [0.437, 0.246], rShoulder: [0.552, 0.226], lHip: [0.478, 0.518], rHip: [0.585, 0.53], lKnee: [0.505, 0.7], lAnkle: [0.575, 0.895], rKnee: [0.578, 0.718], rAnkle: [0.585, 0.935], lWrist: [0.44, 0.445], rWrist: [0.6, 0.465] } },
      { id: 'shoulder', label: 'Shoulder Down', cues: ['Let one shoulder drop forward slightly', 'Turn your nose toward the low shoulder'], joints: { head: [0.492, 0.142], lShoulder: [0.437, 0.246], rShoulder: [0.548, 0.252], lHip: [0.478, 0.518], rHip: [0.585, 0.53], lKnee: [0.505, 0.7], lAnkle: [0.575, 0.895], rKnee: [0.578, 0.718], rAnkle: [0.585, 0.935] } },
    ],
  },
  {
    id: 'reach-up',
    name: 'Reaching Up',
    mood: 'playful',
    settings: ['garden', 'rooftop', 'beach'],
    angle: 'low',
    mirror: false,
    framings: STANDING,
    keywords: ['stretch', 'sky', 'sun', 'arms up', 'hands up'],
    variants: [
      { id: 'straight', cues: ['Both arms straight up, palms open', 'Rise onto the balls of your feet'], joints: { head: [0.5, 0.145], lElbow: [0.435, 0.155], rElbow: [0.565, 0.155], lWrist: [0.425, 0.052], rWrist: [0.575, 0.05] } },
      { id: 'bent', label: 'Elbows Bent', cues: ['Elbows soft, hands framing your face', 'Tilt your head back a little'], joints: { head: [0.5, 0.145], lElbow: [0.375, 0.16], lWrist: [0.455, 0.075], rElbow: [0.625, 0.16], rWrist: [0.545, 0.072] } },
    ],
  },
  {
    id: 'one-arm-up',
    name: 'One Arm Up',
    mood: 'candid',
    settings: ['street', 'rooftop', 'field'],
    angle: 'eye',
    mirror: true,
    framings: STANDING,
    keywords: ['wave', 'single arm', 'half heart', 'hand up'],
    variants: [
      { id: 'reach', cues: ['One arm up like you are showing the sky', 'Let the other hand fall by your side'], joints: { lElbow: [0.4, 0.2], lWrist: [0.372, 0.068], rElbow: [0.585, 0.35], rWrist: [0.6, 0.462] } },
      { id: 'fist', label: 'Closed Fist', cues: ['Same arm up, hand closed', 'Break a small smile, chin up'], joints: { lElbow: [0.4, 0.2], lWrist: [0.385, 0.058], rElbow: [0.585, 0.35], rWrist: [0.6, 0.462] } },
    ],
  },
  {
    id: 'hair-flick',
    name: 'Hand Through Hair',
    mood: 'editorial',
    settings: ['studio', 'window', 'beach'],
    angle: 'eye',
    mirror: true,
    framings: STANDING,
    keywords: ['hair', 'flick', 'salon', 'beauty', 'wind'],
    variants: [
      { id: 'one', cues: ['One hand rests in your hair at the crown', 'Elbow lifts to open your silhouette'], joints: { head: [0.5, 0.132], lElbow: [0.355, 0.305], lWrist: [0.452, 0.145], rElbow: [0.6, 0.36], rWrist: [0.585, 0.472] } },
      { id: 'both', label: 'Both Hands', cues: ['Both hands into the hair, elbows wide', 'Chin level, eyes to the lens'], joints: { head: [0.5, 0.132], lElbow: [0.355, 0.305], lWrist: [0.452, 0.145], rElbow: [0.645, 0.305], rWrist: [0.548, 0.148] } },
    ],
  },
  {
    id: 'look-back',
    name: 'Looking Back',
    mood: 'cinematic',
    settings: ['street', 'garden', 'window'],
    angle: 'eye',
    mirror: true,
    framings: STANDING,
    keywords: ['over shoulder', 'turn', 'walking away', 'glance'],
    variants: [
      { id: 'over', cues: ['Walk away, then turn your chin to the shoulder', 'Keep the torso facing away'], joints: { head: [0.578, 0.152], neck: [0.518, 0.208], lShoulder: [0.452, 0.238], rShoulder: [0.538, 0.248], lElbow: [0.44, 0.35], lWrist: [0.5, 0.44], rElbow: [0.578, 0.352], rWrist: [0.6, 0.425], lHip: [0.468, 0.522], rHip: [0.542, 0.528] } },
      { id: 'turn', label: 'Full Turn', cues: ['Turn the whole torso, not just the neck', 'Let the far arm drift back'], joints: { head: [0.62, 0.158], neck: [0.556, 0.212], lShoulder: [0.452, 0.238], rShoulder: [0.538, 0.248], lElbow: [0.44, 0.35], lWrist: [0.56, 0.42], rElbow: [0.578, 0.352], rWrist: [0.63, 0.4], lHip: [0.468, 0.522], rHip: [0.542, 0.528] } },
    ],
  },
  {
    id: 'jump',
    name: 'Jump',
    mood: 'playful',
    settings: ['beach', 'field', 'rooftop'],
    angle: 'low',
    mirror: false,
    framings: CROPPED,
    keywords: ['air', 'leap', 'happy', 'celebrate', 'joy'],
    variants: [
      { id: 'star', cues: ['Jump and throw the arms out into a star', 'Point the toes, let the hair lift'], joints: { head: [0.5, 0.108], neck: [0.5, 0.175], lShoulder: [0.448, 0.205], rShoulder: [0.552, 0.205], lHip: [0.462, 0.44], rHip: [0.538, 0.44], lKnee: [0.44, 0.615], rKnee: [0.565, 0.615], lAnkle: [0.398, 0.735], rAnkle: [0.605, 0.75], lElbow: [0.335, 0.275], rElbow: [0.665, 0.275], lWrist: [0.275, 0.195], rWrist: [0.725, 0.195] } },
      { id: 'tuck', label: 'Tuck', cues: ['Jump and tuck both knees toward your chest', 'Hug your arms in for the shape'], joints: { head: [0.5, 0.108], neck: [0.5, 0.175], lShoulder: [0.448, 0.205], rShoulder: [0.552, 0.205], lHip: [0.462, 0.44], rHip: [0.538, 0.44], lKnee: [0.455, 0.585], rKnee: [0.55, 0.59], lAnkle: [0.49, 0.665], rAnkle: [0.545, 0.675], lElbow: [0.4, 0.28], rElbow: [0.6, 0.28], lWrist: [0.36, 0.3], rWrist: [0.64, 0.3] } },
    ],
  },
  {
    id: 'twirl',
    name: 'Twirl',
    mood: 'cinematic',
    settings: ['field', 'garden', 'rooftop'],
    angle: 'eye',
    mirror: true,
    framings: CROPPED,
    keywords: ['spin', 'dress', 'skirt', 'movement', 'dance'],
    variants: [
      { id: 'out', cues: ['Arms out level, spin slowly on one foot', 'Let the fabric travel behind you'], joints: { lElbow: [0.335, 0.255], rElbow: [0.665, 0.255], lWrist: [0.245, 0.262], rWrist: [0.755, 0.262], rHip: [0.548, 0.522], rKnee: [0.6, 0.655], rAnkle: [0.665, 0.78], lKnee: [0.468, 0.712], lAnkle: [0.452, 0.932] } },
      { id: 'in', label: 'Arms In', cues: ['Spin with the arms close to your chest', 'Chin toward your shoulder'], joints: { lElbow: [0.4, 0.34], rElbow: [0.6, 0.34], lWrist: [0.35, 0.33], rWrist: [0.65, 0.33], rHip: [0.548, 0.522], rKnee: [0.6, 0.655], rAnkle: [0.665, 0.78], lKnee: [0.468, 0.712], lAnkle: [0.452, 0.932] } },
    ],
  },
  {
    id: 'crouch-hero',
    name: 'Low Crouch',
    mood: 'cinematic',
    settings: ['street', 'night', 'studio'],
    angle: 'low',
    mirror: true,
    framings: SEATED,
    keywords: ['kneel', 'hero', 'drama', 'low', 'street'],
    variants: [
      { id: 'hand', cues: ['One knee down, fingertips to the ground', 'Forearm rests along the raised knee'], joints: { head: [0.442, 0.298], neck: [0.44, 0.365], lShoulder: [0.392, 0.398], rShoulder: [0.492, 0.388], lElbow: [0.335, 0.5], lWrist: [0.398, 0.655], rElbow: [0.555, 0.455], rWrist: [0.498, 0.598], lHip: [0.458, 0.628], rHip: [0.545, 0.635], lKnee: [0.468, 0.7], lAnkle: [0.44, 0.902], rKnee: [0.625, 0.72], rAnkle: [0.662, 0.902] } },
      { id: 'knee', label: 'Elbow on Knee', cues: ['Elbow on the raised knee, chin on the fist', 'Open the other arm out behind you'], joints: { head: [0.452, 0.312], neck: [0.45, 0.375], lShoulder: [0.398, 0.402], rShoulder: [0.498, 0.392], lElbow: [0.42, 0.52], lWrist: [0.455, 0.69], rElbow: [0.575, 0.49], rWrist: [0.64, 0.6], lHip: [0.458, 0.628], rHip: [0.545, 0.635], lKnee: [0.468, 0.7], lAnkle: [0.44, 0.902], rKnee: [0.625, 0.72], rAnkle: [0.662, 0.902] } },
    ],
  },
  {
    id: 'squat',
    name: 'Squat',
    mood: 'street',
    settings: ['street', 'stairs', 'wall'],
    angle: 'eye',
    mirror: false,
    framings: SEATED,
    keywords: ['sit low', 'curb', 'step', 'slav squat'],
    variants: [
      { id: 'knees', cues: ['Sit on your heels, elbows to knees', 'Hands loose, chin slightly down'], joints: { head: [0.5, 0.258], neck: [0.5, 0.322], lShoulder: [0.432, 0.358], rShoulder: [0.568, 0.358], lElbow: [0.468, 0.472], rElbow: [0.545, 0.472], lWrist: [0.44, 0.598], rWrist: [0.56, 0.598], lHip: [0.452, 0.6], rHip: [0.548, 0.6], lKnee: [0.372, 0.648], rKnee: [0.648, 0.648], lAnkle: [0.416, 0.918], rAnkle: [0.585, 0.918] } },
      { id: 'clasped', label: 'Hands Clasped', cues: ['Squat with the hands clasped in front', 'Straighten your back, look up'], joints: { head: [0.5, 0.258], neck: [0.5, 0.322], lShoulder: [0.432, 0.358], rShoulder: [0.568, 0.358], lElbow: [0.455, 0.455], rElbow: [0.545, 0.455], lWrist: [0.487, 0.5], rWrist: [0.513, 0.5], lHip: [0.452, 0.6], rHip: [0.548, 0.6], lKnee: [0.372, 0.648], rKnee: [0.648, 0.648], lAnkle: [0.416, 0.918], rAnkle: [0.585, 0.918] } },
    ],
  },
  {
    id: 'sit-ground',
    name: 'On the Ground',
    mood: 'gentle',
    settings: ['field', 'beach', 'garden'],
    angle: 'high',
    mirror: true,
    framings: SEATED,
    keywords: ['sit', 'grass', 'picnic', 'legs out', 'floor'],
    variants: [
      { id: 'prop', cues: ['Legs out long, lean back on both hands', 'Drop the shoulders away from the ears'], joints: { head: [0.458, 0.298], neck: [0.452, 0.365], lShoulder: [0.398, 0.398], rShoulder: [0.498, 0.398], lElbow: [0.348, 0.5], lWrist: [0.298, 0.62], rElbow: [0.55, 0.5], rWrist: [0.6, 0.62], lHip: [0.448, 0.618], rHip: [0.53, 0.632], lKnee: [0.658, 0.72], rKnee: [0.718, 0.75], lAnkle: [0.822, 0.8], rAnkle: [0.862, 0.83] } },
      { id: 'knee', label: 'One Knee Up', cues: ['One knee up, arm wrapped around it', 'Other leg stretched out long'], joints: { head: [0.44, 0.288], neck: [0.442, 0.355], lShoulder: [0.386, 0.39], rShoulder: [0.49, 0.39], lElbow: [0.372, 0.482], lWrist: [0.462, 0.5], rElbow: [0.545, 0.49], rWrist: [0.61, 0.585], lHip: [0.448, 0.618], rHip: [0.53, 0.632], lKnee: [0.5, 0.49], lAnkle: [0.49, 0.72], rKnee: [0.72, 0.75], rAnkle: [0.865, 0.82] } },
    ],
  },
  {
    id: 'sit-step',
    name: 'Sitting on a Step',
    mood: 'candid',
    settings: ['stairs', 'street', 'cafe'],
    angle: 'eye',
    mirror: true,
    framings: SEATED,
    keywords: ['stairs', 'stoop', 'kerb', 'curb', 'bench'],
    variants: [
      { id: 'elbows', cues: ['Sit forward, elbows on knees', 'Let the hands hang between them'], joints: { head: [0.5, 0.252], neck: [0.5, 0.318], lShoulder: [0.44, 0.362], rShoulder: [0.56, 0.362], lElbow: [0.452, 0.475], lWrist: [0.428, 0.642], rElbow: [0.554, 0.475], rWrist: [0.59, 0.642], lHip: [0.458, 0.578], rHip: [0.55, 0.578], lKnee: [0.392, 0.628], rKnee: [0.624, 0.628], lAnkle: [0.4, 0.905], rAnkle: [0.618, 0.905] } },
      { id: 'chin', label: 'Chin on Hand', cues: ['Chin rests on one hand, elbow on knee', 'Look just past the lens'], joints: { head: [0.49, 0.258], neck: [0.492, 0.322], lShoulder: [0.436, 0.364], rShoulder: [0.554, 0.364], lElbow: [0.44, 0.478], lWrist: [0.47, 0.35], rElbow: [0.56, 0.48], rWrist: [0.6, 0.64], lHip: [0.458, 0.578], rHip: [0.55, 0.578], lKnee: [0.392, 0.628], rKnee: [0.624, 0.628], lAnkle: [0.4, 0.905], rAnkle: [0.618, 0.905] } },
    ],
  },
  {
    id: 'lie-back',
    name: 'Lying Back',
    mood: 'gentle',
    settings: ['field', 'beach', 'studio'],
    angle: 'high',
    mirror: false,
    framings: SEATED,
    keywords: ['lie', 'recline', 'sunbathing', 'ground', 'flat'],
    variants: [
      { id: 'prop', cues: ['Lie back, propped on one elbow', 'Bend the top knee over the bottom leg'], joints: { head: [0.222, 0.5], neck: [0.302, 0.545], lShoulder: [0.358, 0.53], rShoulder: [0.368, 0.6], lElbow: [0.312, 0.622], lWrist: [0.258, 0.7], rElbow: [0.442, 0.558], rWrist: [0.5, 0.622], lHip: [0.578, 0.66], rHip: [0.588, 0.722], lKnee: [0.708, 0.6], rKnee: [0.718, 0.662], lAnkle: [0.838, 0.7], rAnkle: [0.858, 0.762] }, headR: 0.045 },
      { id: 'side', label: 'Side Lean', cues: ['Shift your weight onto the far hip', 'Free arm rests along your side'], joints: { head: [0.238, 0.47], neck: [0.318, 0.518], lShoulder: [0.374, 0.502], rShoulder: [0.384, 0.572], lElbow: [0.33, 0.594], lWrist: [0.276, 0.668], rElbow: [0.458, 0.53], rWrist: [0.516, 0.594], lHip: [0.594, 0.632], rHip: [0.604, 0.694], lKnee: [0.724, 0.572], rKnee: [0.734, 0.634], lAnkle: [0.854, 0.672], rAnkle: [0.874, 0.734] }, headR: 0.045 },
    ],
  },
  {
    id: 'lie-side',
    name: 'On Your Side',
    mood: 'editorial',
    settings: ['studio', 'window', 'beach'],
    angle: 'high',
    mirror: true,
    framings: SEATED,
    keywords: ['lying', 'side', 'floor', 'recline', 'editorial'],
    variants: [
      { id: 'head', cues: ['Lie on your side, head resting on one hand', 'Stack the knees, top one slightly forward'], joints: { head: [0.298, 0.378], neck: [0.378, 0.42], lShoulder: [0.418, 0.398], rShoulder: [0.428, 0.468], lElbow: [0.352, 0.462], lWrist: [0.322, 0.398], rElbow: [0.518, 0.468], rWrist: [0.6, 0.5], lHip: [0.618, 0.548], rHip: [0.628, 0.618], lKnee: [0.74, 0.528], rKnee: [0.75, 0.578], lAnkle: [0.858, 0.548], rAnkle: [0.868, 0.618] }, headR: 0.045 },
      { id: 'arm', label: 'Arm Down', cues: ['Side-lying with the free arm stretched down', 'Reach the fingertips past your knee'], joints: { head: [0.298, 0.378], neck: [0.378, 0.42], lShoulder: [0.418, 0.398], rShoulder: [0.428, 0.468], lElbow: [0.352, 0.462], lWrist: [0.322, 0.398], rElbow: [0.55, 0.448], rWrist: [0.68, 0.478], lHip: [0.618, 0.548], rHip: [0.628, 0.618], lKnee: [0.74, 0.528], rKnee: [0.75, 0.578], lAnkle: [0.858, 0.548], rAnkle: [0.868, 0.618] }, headR: 0.045 },
    ],
  },
  {
    id: 'rail-lean',
    name: 'Back to the Railing',
    mood: 'cinematic',
    settings: ['rooftop', 'night', 'window'],
    angle: 'eye',
    mirror: true,
    framings: STANDING,
    keywords: ['railing', 'balcony', 'roof', 'bridge', 'city'],
    variants: [
      { id: 'elbows', cues: ['Lean back, elbows resting behind you on the rail', 'Chest opens, chin lifts slightly'], joints: { head: [0.47, 0.158], neck: [0.47, 0.225], lShoulder: [0.418, 0.255], rShoulder: [0.522, 0.25], lElbow: [0.398, 0.4], lWrist: [0.362, 0.462], rElbow: [0.548, 0.395], rWrist: [0.585, 0.455], lHip: [0.468, 0.545], rHip: [0.542, 0.55], rKnee: [0.62, 0.71], rAnkle: [0.545, 0.88] } },
      { id: 'foot', label: 'Foot Up', cues: ['One foot rests on the lower rail', 'Keep the hips square to the view'], joints: { head: [0.47, 0.158], neck: [0.47, 0.225], lShoulder: [0.418, 0.255], rShoulder: [0.522, 0.25], lElbow: [0.398, 0.4], lWrist: [0.362, 0.462], rElbow: [0.548, 0.395], rWrist: [0.585, 0.455], lHip: [0.468, 0.545], rHip: [0.542, 0.55], rKnee: [0.655, 0.66], rAnkle: [0.6, 0.79] } },
    ],
  },
  {
    id: 'clasped-front',
    name: 'Hands Clasped',
    mood: 'gentle',
    settings: ['garden', 'window', 'studio'],
    angle: 'eye',
    mirror: false,
    framings: STANDING,
    keywords: ['clasp', 'shy', 'wedding', 'formal', 'calm'],
    variants: [
      { id: 'low', cues: ['Clasp your hands low in front of you', 'Elbows soft, shoulders down'], joints: { lElbow: [0.438, 0.352], rElbow: [0.562, 0.352], lWrist: [0.482, 0.448], rWrist: [0.518, 0.448] } },
      { id: 'back', label: 'Behind Back', cues: ['Hands clasped behind you, chest open', 'Feet a little apart, weight even'], joints: { lElbow: [0.418, 0.36], rElbow: [0.582, 0.36], lWrist: [0.455, 0.515], rWrist: [0.545, 0.515] } },
    ],
  },
  {
    id: 'jacket',
    name: 'Jacket Over Shoulder',
    mood: 'editorial',
    settings: ['street', 'studio', 'rooftop'],
    angle: 'eye',
    mirror: true,
    framings: STANDING,
    keywords: ['coat', 'blazer', 'fashion', 'over shoulder', 'layers'],
    variants: [
      { id: 'shoulder', cues: ['Jacket hooked over one shoulder by a finger', 'Other hand in your pocket'], joints: { lElbow: [0.398, 0.328], lWrist: [0.462, 0.205], rElbow: [0.582, 0.352], rWrist: [0.532, 0.505] } },
      { id: 'forearm', label: 'On Forearm', cues: ['Jacket folded over the forearm instead', 'Turn a quarter away from the lens'], joints: { lElbow: [0.36, 0.4], lWrist: [0.44, 0.38], rElbow: [0.582, 0.352], rWrist: [0.532, 0.505] } },
    ],
  },
  {
    id: 'peace-cheek',
    name: 'Peace by the Cheek',
    mood: 'playful',
    settings: ['cafe', 'street', 'night'],
    angle: 'eye',
    mirror: true,
    framings: STANDING,
    keywords: ['v sign', 'peace', 'selfie', 'cute', 'two fingers'],
    variants: [
      { id: 'cheek', cues: ['Two fingers up beside your cheek', 'Elbow out, head tilts toward it'], joints: { head: [0.5, 0.138], lElbow: [0.362, 0.33], lWrist: [0.452, 0.205], rElbow: [0.588, 0.352], rWrist: [0.6, 0.462] } },
      { id: 'eye', label: 'Over the Eye', cues: ['Fingers just over one eye, elbow high', 'Other hand relaxed at your side'], joints: { head: [0.5, 0.138], lElbow: [0.352, 0.3], lWrist: [0.468, 0.152], rElbow: [0.588, 0.352], rWrist: [0.6, 0.462] } },
    ],
  },
  {
    id: 'point-away',
    name: 'Looking at Something',
    mood: 'cinematic',
    settings: ['street', 'rooftop', 'beach'],
    angle: 'eye',
    mirror: true,
    framings: STANDING,
    keywords: ['point', 'gaze away', 'looking off', 'distance', 'candid'],
    variants: [
      { id: 'out', cues: ['Point at something out of frame, follow it with your eyes', 'Free hand stays loose at your side'], joints: { head: [0.545, 0.142], neck: [0.515, 0.207], lShoulder: [0.452, 0.24], rShoulder: [0.542, 0.232], rElbow: [0.638, 0.29], rWrist: [0.752, 0.242], lElbow: [0.44, 0.352], lWrist: [0.443, 0.455] } },
      { id: 'up', label: 'Point Up', cues: ['Point upward, tilt your chin after it', 'Let the free hand drift to your hip'], joints: { head: [0.536, 0.138], neck: [0.512, 0.205], lShoulder: [0.452, 0.24], rShoulder: [0.542, 0.232], rElbow: [0.6, 0.23], rWrist: [0.688, 0.125], lElbow: [0.44, 0.352], lWrist: [0.443, 0.455] } },
    ],
  },
  {
    id: 'hug-knees',
    name: 'Hugging Your Knees',
    mood: 'gentle',
    settings: ['beach', 'field', 'stairs'],
    angle: 'high',
    mirror: true,
    framings: SEATED,
    keywords: ['hug', 'knees', 'cosy', 'small', 'seated'],
    variants: [
      { id: 'wrapped', cues: ['Sit with the knees up, arms wrapped round them', 'Rest your cheek on one knee'], joints: { head: [0.418, 0.338], neck: [0.432, 0.402], lShoulder: [0.378, 0.432], rShoulder: [0.476, 0.428], lElbow: [0.398, 0.502], lWrist: [0.502, 0.552], rElbow: [0.532, 0.49], rWrist: [0.575, 0.545], lHip: [0.442, 0.658], rHip: [0.52, 0.665], lKnee: [0.52, 0.52], lAnkle: [0.498, 0.802], rKnee: [0.6, 0.53], rAnkle: [0.578, 0.812] } },
      { id: 'chin', label: 'Chin on Knee', cues: ['Knees up, chin balanced on one knee', 'Arms folded on top of your shins'], joints: { head: [0.452, 0.462], neck: [0.45, 0.5], lShoulder: [0.402, 0.52], rShoulder: [0.496, 0.518], lElbow: [0.43, 0.575], lWrist: [0.52, 0.6], rElbow: [0.545, 0.565], rWrist: [0.59, 0.598], lHip: [0.442, 0.658], rHip: [0.52, 0.665], lKnee: [0.52, 0.52], lAnkle: [0.498, 0.802], rKnee: [0.6, 0.53], rAnkle: [0.578, 0.812] } },
    ],
  },
  {
    id: 'side-stretch',
    name: 'Side Stretch',
    mood: 'athletic',
    settings: ['garden', 'rooftop', 'studio'],
    angle: 'low',
    mirror: true,
    framings: STANDING,
    keywords: ['stretch', 'yoga', 'sport', 'gym', 'bend'],
    variants: [
      { id: 'reach', cues: ['One arm arcs overhead, hip pushes the other way', 'Make the longest line you can'], joints: { head: [0.475, 0.14], lShoulder: [0.43, 0.248], rShoulder: [0.548, 0.235], lElbow: [0.358, 0.19], lWrist: [0.472, 0.098], rElbow: [0.6, 0.358], rWrist: [0.632, 0.468], lHip: [0.44, 0.528], rHip: [0.518, 0.525], lKnee: [0.455, 0.712], lAnkle: [0.428, 0.932], rKnee: [0.535, 0.705], rAnkle: [0.552, 0.925] } },
      { id: 'bent', label: 'Bent Elbow', cues: ['Elbow bent, hand behind your head', 'Lean away until you feel the ribs open'], joints: { head: [0.475, 0.14], lShoulder: [0.43, 0.248], rShoulder: [0.548, 0.235], lElbow: [0.4, 0.165], lWrist: [0.44, 0.055], rElbow: [0.6, 0.358], rWrist: [0.632, 0.468], lHip: [0.44, 0.528], rHip: [0.518, 0.525], lKnee: [0.455, 0.712], lAnkle: [0.428, 0.932], rKnee: [0.535, 0.705], rAnkle: [0.552, 0.925] } },
    ],
  },
  {
    id: 'cap-brim',
    name: 'Adjusting the Cap',
    mood: 'street',
    settings: ['street', 'night', 'rooftop'],
    angle: 'eye',
    mirror: false,
    framings: STANDING,
    keywords: ['hat', 'cap', 'brim', 'snapback', 'hood'],
    variants: [
      { id: 'two', cues: ['Thumbs under the brim, fingertips on top', 'Eyes just under the edge of the cap'], joints: { lElbow: [0.395, 0.302], rElbow: [0.605, 0.302], lWrist: [0.472, 0.188], rWrist: [0.528, 0.188] } },
      { id: 'one', label: 'One Hand', cues: ['One hand pulls the brim down a touch', 'Other arm hangs with a slight bend'], joints: { lElbow: [0.395, 0.302], lWrist: [0.472, 0.188], rElbow: [0.582, 0.352], rWrist: [0.6, 0.462] } },
    ],
  },
  {
    id: 'back-view',
    name: 'Facing Away',
    mood: 'cinematic',
    settings: ['beach', 'rooftop', 'field'],
    angle: 'eye',
    mirror: true,
    framings: STANDING,
    keywords: ['back', 'away', 'rear', 'hair', 'horizon'],
    variants: [
      { id: 'hair', cues: ['Face the horizon, hands in your hair', 'Elbows open so the arms make a frame'], joints: { lShoulder: [0.428, 0.242], rShoulder: [0.572, 0.242], lElbow: [0.3, 0.322], lWrist: [0.442, 0.152], rElbow: [0.7, 0.322], rWrist: [0.558, 0.152], lHip: [0.455, 0.528], rHip: [0.545, 0.528] } },
      { id: 'hips', label: 'Hands on Hips', cues: ['Face away, hands resting on your hips', 'Shoulders square, chin lifted'], joints: { lShoulder: [0.428, 0.242], rShoulder: [0.572, 0.242], lElbow: [0.352, 0.34], lWrist: [0.455, 0.512], rElbow: [0.648, 0.34], rWrist: [0.545, 0.512], lHip: [0.455, 0.528], rHip: [0.545, 0.528] } },
    ],
  },
];

function poseName(a: Archetype, v: Variant, side: Side, framing: Framing): string {
  const parts = [a.name];
  if (v.label) parts.push(v.label);
  if (a.mirror && side === 'right') parts.push('Right');
  if (framing !== 'full') parts.push(FRAMING_SHORT[framing]);
  return parts.join(' · ');
}

function build(): Pose[] {
  const out: Pose[] = [];
  ARCHETYPES.forEach((a) => {
    const sides: Side[] = a.mirror ? ['left', 'right'] : ['left'];
    const baseRig = (v: Variant) => makeRig(v.joints ?? {}, v.headR);
    a.variants.forEach((v) => {
      sides.forEach((side) => {
        a.framings.forEach((framing) => {
          const oriented = orientRig(baseRig(v), side);
          out.push({
            id: `${a.id}-${v.id}-${side === 'right' ? 'r' : 'l'}-${framing}`,
            name: poseName(a, v, side, framing),
            short: [a.name, v.label].filter(Boolean).join(' · '),
            archetypeId: a.id,
            variantId: v.id,
            variantLabel: v.label ?? '',
            mood: a.mood,
            settings: a.settings,
            angle: a.angle,
            framing,
            side,
            rig: frameRig(oriented, framing),
            cues: [FRAMING_CUE[framing], ...v.cues, ANGLE_CUE[a.angle]],
            keywords: [...a.keywords, ...(v.label ? [v.label.toLowerCase()] : []), FRAMING_SHORT[framing].toLowerCase()],
          });
        });
      });
    });
  });
  return out;
}

export const POSES: Pose[] = build();

export const POSE_BY_ID: Record<string, Pose> = POSES.reduce<Record<string, Pose>>((acc, p) => {
  acc[p.id] = p;
  return acc;
}, {});

export const POSE_COUNT = POSES.length;
export const ARCHETYPE_COUNT = ARCHETYPES.length;

export function getPose(id: string | null | undefined): Pose | null {
  if (!id) return null;
  return POSE_BY_ID[id] ?? null;
}

export type PoseFilter = { mood?: Mood | 'all'; saved?: string[]; savedOnly?: boolean };

/**
 * Search across the name, the mood, the settings and the aliases.
 * A prefix hit on the name beats a hit in the tags, so typing "hands" puts
 * every hands pose above the ones that merely happen to be shot on a street.
 */
export function searchPoses(query: string, filter: PoseFilter = {}): Pose[] {
  const q = query.trim().toLowerCase();
  const tokens = q.split(/\s+/).filter(Boolean);
  const saved = filter.saved ?? [];
  let list = POSES.filter((p) => (filter.mood && filter.mood !== 'all' ? p.mood === filter.mood : true));
  if (filter.savedOnly) list = list.filter((p) => saved.includes(p.id));
  if (!tokens.length) return list;

  const scored: { p: Pose; s: number }[] = [];
  list.forEach((p) => {
    const name = p.name.toLowerCase();
    const tags = [p.mood, ...p.settings, ...p.keywords].join(' ');
    let score = 0;
    let matchedAll = true;
    tokens.forEach((t) => {
      const inName = name.includes(t);
      const inTags = tags.includes(t);
      if (!inName && !inTags) matchedAll = false;
      // a name hit outranks a tag hit, and the first word outranks the rest
      if (inName) score += name.startsWith(t) ? 10 : 6;
      if (inTags) score += 1;
    });
    if (matchedAll) scored.push({ p, s: score });
  });
  scored.sort((a, b) => b.s - a.s || a.p.name.localeCompare(b.p.name));
  return scored.map((x) => x.p);
}

/** how many poses each mood holds — used on the filter chips */
export function moodCounts(): Record<string, number> {
  return POSES.reduce<Record<string, number>>((acc, p) => {
    acc[p.mood] = (acc[p.mood] ?? 0) + 1;
    return acc;
  }, {});
}
