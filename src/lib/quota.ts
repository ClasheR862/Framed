/** Daily scan allowance for the free tier. Pure so it can be tested. */
export type QuotaState = {
  /** ISO day, e.g. 2026-12-30 */
  day: string;
  used: number;
};

export const todayKey = (now = new Date()): string =>
  `${now.getFullYear()}-${`${now.getMonth() + 1}`.padStart(2, '0')}-${`${now.getDate()}`.padStart(2, '0')}`;

export function rollQuota(state: QuotaState | null, now = new Date()): QuotaState {
  const day = todayKey(now);
  if (!state || state.day !== day) return { day, used: 0 };
  return state;
}

export function remainingScans(state: QuotaState | null, limit: number, now = new Date()): number {
  const q = rollQuota(state, now);
  return Math.max(0, limit - q.used);
}

export function consumeScan(state: QuotaState | null, limit: number, now = new Date()): { state: QuotaState; allowed: boolean } {
  const q = rollQuota(state, now);
  if (q.used >= limit) return { state: q, allowed: false };
  return { state: { day: q.day, used: q.used + 1 }, allowed: true };
}
