/**
 * Billing boundary.
 *
 * Everything the app knows about "am I Pro?" comes through here, so wiring Google Play
 * Billing (or RevenueCat, which is what the iOS original uses) later is a single-file
 * change. The demo build unlocks locally and says so out loud — no fake charge screen.
 *
 * To go live:
 *   npm i react-native-iap            (or @revenuecat/purchases-expo)
 *   configure the products in Play Console and replace the two functions below.
 *   product ids: cadre_pro_monthly, cadre_pro_yearly, cadre_pro_lifetime
 */
export type PurchaseOutcome = {
  ok: boolean;
  message: string;
  /** true when nothing was charged (demo / already owned) */
  demo?: boolean;
};

export const PRODUCTS = {
  monthly: 'cadre_pro_monthly',
  yearly: 'cadre_pro_yearly',
  lifetime: 'cadre_pro_lifetime',
} as const;

export async function purchasePro(_plan: keyof typeof PRODUCTS = 'yearly'): Promise<PurchaseOutcome> {
  // TODO(billing): replace with Play Billing / RevenueCat purchase flow.
  return {
    ok: true,
    demo: true,
    message: 'Pro unlocked for this build — no payment was taken.',
  };
}

export async function restorePurchases(): Promise<PurchaseOutcome> {
  // TODO(billing): restore entitlements from the store.
  return { ok: false, message: 'No purchases to restore in this build.' };
}
