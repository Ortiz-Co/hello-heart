import { getRouteApi } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { adminClientsQuery } from "@/lib/admin-queries";
import { resolveAdminCompany } from "@/lib/admin-company";

export function useAdminCompany() {
  const { client } = getRouteApi("/_authenticated/admin").useSearch();
  const { data: companies } = useSuspenseQuery(adminClientsQuery());
  return resolveAdminCompany(companies, client);
}
