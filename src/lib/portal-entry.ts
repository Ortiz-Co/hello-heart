/** Decide the destination without exposing stored codes to the browser. */
export function portalDestination(adminMatch: boolean, shopClientId: string | null): "admin" | "shop" | null {
  return adminMatch ? "admin" : shopClientId ? "shop" : null;
}