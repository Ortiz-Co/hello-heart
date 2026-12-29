// Each admin area ("group") has its own 4-digit code, companies, inventory, orders and settings.
export const HELLO_HEART_GROUP_ID = "aaaaaaaa-0000-4000-8000-000000000001";

export type AdminGroupCode = { id: string; code: string | null; desk_email: string };

/** The admin area a typed code opens, or null. Compares against every area so timing does not depend on which matched. */
export function matchAdminGroup<G extends { code: string | null }>(
  typed: string,
  groups: G[],
  matches: (input: string, expected: string) => boolean,
): G | null {
  let found: G | null = null;
  for (const g of groups) {
    if (g.code && matches(typed, g.code) && !found) found = g;
  }
  return found;
}
