/** Both staff role and caller-scoped company visibility are required. */
export function assertAdminShopAccess(isAdmin: boolean, canViewCompany: boolean): void {
  if (!isAdmin || !canViewCompany) throw new Error("You do not have admin access to this shop.");
}
