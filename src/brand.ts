/**
 * Single source of truth for naming and voice.
 * Rename the product here and nowhere else.
 */
export const brand = {
  name: 'Cadre',
  upper: 'CADRE',
  /** what the app is, one line */
  tagline: 'The camera that finds the frame.',
  /** the two-beat version used on the onboarding splash */
  promise: ['What you see.', 'What Cadre sees.'],
  /** app store subtitle */
  subtitle: 'Camera coach & film lab',
  contact: 'contact@cadre.app',
  /** the look name printed on the contact sheet edge */
  sheetLabel: 'CADRE 400',
  /** printed on the negative rebate */
  rebateText: 'CADRE 400',
  freeScansPerDay: 3,
  proPriceLabel: '₹299 / year',
  year: new Date().getFullYear(),
} as const;
