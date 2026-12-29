/** Resolve only a company the signed-in admin can actually see. */
export function resolveAdminCompany<T extends { id: string }>(companies: T[], requested?: string): T | undefined {
  return companies.find((company) => company.id === requested) ?? companies[0];
}
