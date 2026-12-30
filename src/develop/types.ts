export type ImagePixels = {
  data: Uint8ClampedArray;
  width: number;
  height: number;
};

export type Light = {
  exposure: number; // -100..100 (≈ ±1.5 EV)
  contrast: number;
  highlights: number;
  shadows: number;
  whites: number;
  blacks: number;
  fade: number;
  temperature: number;
  tint: number;
};

export type Effects = {
  grain: number; // 0..100
  grainSize: number; // 0..100
  halation: number;
  glow: number;
  leak: number;
  leakColor: 'amber' | 'coral' | 'ice';
  scratches: number;
  dust: number;
  vignette: number;
};

export type FrameStyle = 'none' | 'white' | 'paper' | 'black' | 'negative' | 'specs';

export type Recipe = {
  lookId: string;
  light: Light;
  effects: Effects;
  saturation: number; // -100..100
  frameStyle: FrameStyle;
  dateStamp: boolean;
  dateText: string;
  specLine: string;
};

export const defaultLight = (): Light => ({
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  whites: 0,
  blacks: 0,
  fade: 0,
  temperature: 0,
  tint: 0,
});

export const defaultEffects = (): Effects => ({
  grain: 0,
  grainSize: 50,
  halation: 0,
  glow: 0,
  leak: 0,
  leakColor: 'amber',
  scratches: 0,
  dust: 0,
  vignette: 0,
});

export const neutralRecipe = (lookId = 'clear'): Recipe => ({
  lookId,
  light: defaultLight(),
  effects: defaultEffects(),
  saturation: 0,
  frameStyle: 'none',
  dateStamp: false,
  dateText: formatStamp(new Date()),
  specLine: '',
});

/** the amber dot-matrix stamp, e.g. `9 05 '26` */
export function formatStamp(d: Date): string {
  const day = d.getDate();
  const mm = `${d.getMonth() + 1}`.padStart(2, '0');
  const yy = `${d.getFullYear()}`.slice(2);
  return `${day} ${mm} '${yy}`;
}

export function lightIsNeutral(l: Light): boolean {
  return Object.values(l).every((v) => Math.abs(v) < 0.5);
}

export function effectsAreNeutral(e: Effects): boolean {
  return (
    e.grain < 0.5 &&
    e.halation < 0.5 &&
    e.glow < 0.5 &&
    e.leak < 0.5 &&
    e.scratches < 0.5 &&
    e.dust < 0.5 &&
    e.vignette < 0.5
  );
}
