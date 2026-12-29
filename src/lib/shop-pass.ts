// Browser-side copy of the shop pass, sent with every shop request so the shop stays open
// even when the browser blocks the shop cookie. Safe to call during server rendering (returns undefined).
const key = (clientId: string) => `shop-pass:${clientId}`;

export function shouldEnterShopCode(unlocked: boolean, freshEntry: boolean): boolean {
  return freshEntry || !unlocked;
}

export function readShopPass(clientId: string): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.localStorage.getItem(key(clientId)) ?? undefined;
  } catch {
    return undefined;
  }
}

export function clearShopPass(clientId: string): void {
  try {
    window.localStorage.removeItem(key(clientId));
  } catch {
    // Storage unavailable: nothing to clear.
  }
}

export function saveShopPass(clientId: string, pass: string): void {
  try {
    window.localStorage.setItem(key(clientId), pass);
  } catch {
    // Storage unavailable: the cookie is the only way in for this browser.
  }
}
