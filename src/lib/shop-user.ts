import { useSyncExternalStore } from "react";

// Who is shopping right now, shared between the shop page and the top bar.
export type ShopUser = { clientId: string; memberId: string | null; name: string | null; flush: () => void };

let current: ShopUser | null = null;
const listeners = new Set<() => void>();

export function setShopUser(next: ShopUser | null): void {
  current = next;
  listeners.forEach((l) => l());
}

export function getShopUser(): ShopUser | null {
  return current;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useShopUser(): ShopUser | null {
  return useSyncExternalStore(subscribe, () => current, () => null);
}
