import { Platform } from 'react-native';

/**
 * Design tokens lifted from the Framed teardown (docs/framed-teardown.md §5):
 * black chrome, film yellow used only for meaning, cream contact sheets,
 * amber dot-matrix stamps, mono micro-caps for metadata.
 */
export const colors = {
  black: '#0A0A0A',
  blackSoft: '#111112',
  chrome: 'rgba(14,14,15,0.72)',
  pill: 'rgba(38,38,40,0.72)',
  pillActive: '#F5E400',

  yellow: '#F5E400',
  yellowDim: 'rgba(245,228,0,0.45)',
  amber: '#E9964E',
  coral: '#E2513C',

  cream: '#F3EDE2',
  paper: '#FAF8F2',

  white: '#FFFFFF',
  text: '#F7F6F2',
  textDim: 'rgba(247,246,242,0.62)',
  textFaint: 'rgba(247,246,242,0.38)',

  line: 'rgba(255,255,255,0.14)',
  danger: '#FF5A45',
  ready: '#F5E400',
} as const;

export const space = {
  xs: 4,
  s: 8,
  m: 12,
  l: 16,
  xl: 22,
  xxl: 32,
  xxxl: 48,
} as const;

export const radii = {
  s: 8,
  m: 12,
  l: 16,
  xl: 22,
  pill: 999,
} as const;

export const type = {
  family: {
    sans: 'Inter_400Regular',
    sansMedium: 'Inter_500Medium',
    sansSemi: 'Inter_600SemiBold',
    sansBold: 'Inter_700Bold',
    mono: 'JetBrainsMono_400Regular',
    monoMedium: 'JetBrainsMono_500Medium',
  },
  /** uppercase micro-caps metadata: `1/125 · ISO 400`, `FRAMED 400` */
  micro: {
    fontFamily: 'JetBrainsMono_500Medium',
    fontSize: 10,
    letterSpacing: 1.4,
    textTransform: 'uppercase' as const,
  },
  caption: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    letterSpacing: 0.2,
  },
  body: {
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    lineHeight: 22,
    letterSpacing: 0.1,
  },
  label: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    letterSpacing: 1.6,
    textTransform: 'uppercase' as const,
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -0.8,
  },
  display: {
    fontFamily: 'Inter_700Bold',
    fontSize: 40,
    lineHeight: 42,
    letterSpacing: -1.4,
  },
} as const;

export const shadow = Platform.select({
  android: { elevation: 0 },
  default: {
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
}) as object;
