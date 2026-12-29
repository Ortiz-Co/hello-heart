// Wrong admin-code limits within the lock window: per network address, and across everyone.
export const LOCK_WINDOW_MINUTES = 15;
export const MAX_FAILS_PER_IP = 5;
export const MAX_FAILS_TOTAL = 25;

export function isLockedOut(ipFails: number, totalFails: number): boolean {
  return ipFails >= MAX_FAILS_PER_IP || totalFails >= MAX_FAILS_TOTAL;
}
