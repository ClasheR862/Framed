import type { Effects, Light, Recipe } from './types';
import { defaultEffects, defaultLight, formatStamp } from './types';

export type CurveId = 'linear' | 'film' | 'fade' | 'punch' | 'mono' | 'warm' | 'cool' | 'soft';

export type Look = {
  id: string;
  /** shown in the carousel, uppercase */
  name: string;
  /** one-line description in the look sheet */
  note: string;
  curve: CurveId;
  light: Partial<Light>;
  effects: Partial<Effects>;
  saturation: number;
  /** 3x3 colour matrix, row-major, applied after the tone curve */
  matrix?: number[];
  /** free tier? */
  pro: boolean;
  /** swatch used by the carousel placeholder and the library card */
  swatch: [string, string];
};

/**
 * Nine looks, each a starting point you can take apart.
 * Free: CLEAR / HONEY / SIENNA. The rest are Pro.
 */
export const LOOKS: Look[] = [
  {
    id: 'clear',
    name: 'Clear',
    note: 'Honest colour, gentle film curve. Where everything starts.',
    curve: 'film',
    light: { contrast: 6 },
    effects: {},
    saturation: 2,
    pro: false,
    swatch: ['#9FB4C7', '#E9E2D2'],
  },
  {
    id: 'honey',
    name: 'Honey',
    note: 'Warm highlights, golden skin, shadows that stay open.',
    curve: 'warm',
    light: { temperature: 26, contrast: 8, shadows: 12, fade: 6 },
    effects: { halation: 14, glow: 8, grain: 10 },
    saturation: 6,
    pro: false,
    swatch: ['#E0A24C', '#F6E3C0'],
  },
  {
    id: 'sienna',
    name: 'Sienna',
    note: 'Reds pushed, greens pulled back. Late afternoon.',
    curve: 'warm',
    light: { temperature: 18, contrast: 16, blacks: -8 },
    effects: { grain: 16, vignette: 14 },
    saturation: 18,
    matrix: [1.06, 0.02, -0.02, 0.01, 1.0, -0.01, -0.03, 0.01, 0.95],
    pro: false,
    swatch: ['#C25A3A', '#F0C9A8'],
  },
  {
    id: 'archive',
    name: 'Archive',
    note: 'Faded library light. Green shadows, dusty whites.',
    curve: 'fade',
    light: { contrast: -8, fade: 26, shadows: 18, temperature: -6 },
    effects: { grain: 28, dust: 14, vignette: 12 },
    saturation: -14,
    matrix: [0.96, 0.03, 0.0, 0.0, 1.0, 0.02, 0.0, 0.04, 0.94],
    pro: true,
    swatch: ['#8E9A86', '#E7E2D3'],
  },
  {
    id: 'relic',
    name: 'Relic',
    note: 'A roll found in a drawer. Scratched, warm, forgiving.',
    curve: 'fade',
    light: { fade: 34, contrast: -14, highlights: -12, temperature: 14 },
    effects: { grain: 42, scratches: 30, dust: 26, halation: 18, leak: 22 },
    saturation: -6,
    pro: true,
    swatch: ['#B08056', '#EADFC8'],
  },
  {
    id: 'mono',
    name: 'Mono',
    note: 'Silver print with a whisper of selenium in the blacks.',
    curve: 'mono',
    light: { contrast: 18, blacks: -6 },
    effects: { grain: 22, vignette: 18 },
    saturation: -100,
    matrix: [0.98, 0.0, 0.0, 0.0, 0.98, 0.0, 0.0, 0.02, 1.02],
    pro: true,
    swatch: ['#3A3A3A', '#D9D5CC'],
  },
  {
    id: 'n1600',
    name: 'N1600',
    note: 'Tungsten at 1600. Cool shadows, hot highlights, real grain.',
    curve: 'cool',
    light: { exposure: 6, contrast: 14, temperature: -18, tint: 8, shadows: -10 },
    effects: { grain: 58, halation: 34, glow: 16, vignette: 24 },
    saturation: 4,
    matrix: [1.02, 0.0, 0.04, 0.0, 1.0, 0.05, 0.02, 0.0, 1.1],
    pro: true,
    swatch: ['#3E4A63', '#D8C8B4'],
  },
  {
    id: 'coast',
    name: 'Coast',
    note: 'Sea air. Cyan shadows, clean highlights, easy contrast.',
    curve: 'soft',
    light: { temperature: -12, contrast: 6, shadows: 14, highlights: -6 },
    effects: { glow: 10, vignette: 10 },
    saturation: 8,
    matrix: [0.98, 0.0, 0.0, 0.0, 1.01, 0.02, 0.0, 0.03, 1.06],
    pro: true,
    swatch: ['#7FA3A8', '#E4EDEA'],
  },
  {
    id: 'paper',
    name: 'Paper',
    note: 'A print on matte stock. Cream whites, quiet blacks.',
    curve: 'soft',
    light: { fade: 18, contrast: -6, temperature: 8, highlights: -10 },
    effects: { grain: 12, vignette: 8 },
    saturation: -8,
    pro: true,
    swatch: ['#CFC3AC', '#F4EFE3'],
  },
];

export const LOOK_BY_ID: Record<string, Look> = Object.fromEntries(LOOKS.map((l) => [l.id, l]));

export function getLook(id: string): Look {
  return LOOK_BY_ID[id] ?? LOOKS[0];
}

/** Applies a look to a recipe, leaving user tweaks untouched afterwards. */
export function applyLook(recipe: Recipe, lookId: string): Recipe {
  const look = getLook(lookId);
  const light = { ...defaultLight(), ...look.light };
  const effects = { ...defaultEffects(), ...defaultEffectsFor(recipe), ...look.effects };
  return { ...recipe, lookId: look.id, light, effects, saturation: look.saturation };
}

function defaultEffectsFor(recipe: Recipe): Partial<Effects> {
  return {
    grainSize: recipe.effects.grainSize,
    leakColor: recipe.effects.leakColor,
  };
}

export function starterRecipe(): Recipe {
  return applyLook(
    {
      lookId: 'clear',
      light: defaultLight(),
      effects: defaultEffects(),
      saturation: 0,
      frameStyle: 'white',
      dateStamp: true,
      dateText: formatStamp(new Date()),
      specLine: '',
    },
    'clear',
  );
}
