/**
 * Build flags.
 *
 * `proFree` unlocks every Pro feature without a purchase, so the app can be tested
 * end to end before billing exists. It is not a hidden cheat: the paywall says so in
 * words, and Settings shows the state. Set it to false when Play Billing goes live.
 */
export const BUILD = {
  /** every Pro feature unlocked, nothing is charged */
  proFree: true,
  /** shown wherever a purchase would normally happen */
  proFreeNote: 'Pro is unlocked in this test build — nothing is charged.',
} as const;

export type BuildFlags = typeof BUILD;
