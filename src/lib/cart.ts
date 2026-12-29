export type CartLine = { itemId: string; quantity: number };

/** Keeps a requested quantity between 0 and what is on hand. */
export function clampQuantity(requested: number, available: number): number {
  if (!Number.isFinite(requested) || requested <= 0) return 0;
  const max = Math.max(0, Math.floor(available));
  return Math.min(Math.floor(requested), max);
}

/** Turns the cart map into order lines, dropping empty lines. */
export function cartToLines(cart: Record<string, number>): CartLine[] {
  return Object.entries(cart)
    .filter(([, q]) => q > 0)
    .map(([itemId, quantity]) => ({ itemId, quantity }));
}

/** Cart items that can't be ordered: anything no longer among the client's visible products. */
export function itemsNotOffered(lines: CartLine[], offered: string[] | null | undefined): string[] {
  const allowed = new Set(offered ?? []);
  return lines.filter((l) => !allowed.has(l.itemId)).map((l) => l.itemId);
}

export function cartCount(cart: Record<string, number>): number {
  return Object.values(cart).reduce((sum, q) => sum + (q > 0 ? q : 0), 0);
}

/** A saved cart brought back for the current catalog: unknown products dropped, quantities kept within what is on hand. */
export function restoreCart(
  saved: Record<string, unknown> | null | undefined,
  items: { id: string; quantity: number }[],
): Record<string, number> {
  const onHand = new Map(items.map((i) => [i.id, i.quantity]));
  const out: Record<string, number> = {};
  for (const [id, q] of Object.entries(saved ?? {})) {
    const available = onHand.get(id);
    if (available === undefined || typeof q !== "number") continue;
    const kept = clampQuantity(q, available);
    if (kept > 0) out[id] = kept;
  }
  return out;
}

/** Cart lines asking for more than is left on hand now (stock can drop while a cart sits). */
export function itemsOverStock(lines: CartLine[], items: { id: string; quantity: number }[]): string[] {
  const onHand = new Map(items.map((i) => [i.id, i.quantity]));
  return lines.filter((l) => l.quantity > Math.max(0, onHand.get(l.itemId) ?? 0)).map((l) => l.itemId);
}
