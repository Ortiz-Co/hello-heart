import { queryOptions, useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  getCompany,
  getEvent,
  getOrder,
  getSettings,
  listCompanies,
  listEventOrders,
  listEvents,
  listInventory,
  listOrders,
} from "@/lib/admin.functions";
import { errorMessage } from "@/lib/format";
import { getMe, listPeople } from "@/lib/people.functions";
import type { OrderStatusName } from "@/lib/types";

export type { AdminClient } from "@/lib/admin.functions";

export const meQuery = () => queryOptions({ queryKey: ["me"], queryFn: () => getMe(), staleTime: 60_000 });

export const adminClientsQuery = () =>
  queryOptions({ queryKey: ["admin", "clients"], queryFn: () => listCompanies() });

export const adminClientQuery = (id: string) =>
  queryOptions({ queryKey: ["admin", "client", id], queryFn: () => getCompany({ data: { id } }) });

export const adminEventsQuery = (clientId?: string) =>
  queryOptions({
    queryKey: ["admin", "events", clientId],
    queryFn: () => listEvents({ data: clientId ? { clientId } : {} }),
  });

export const adminEventQuery = (id: string) =>
  queryOptions({ queryKey: ["admin", "event", id], queryFn: () => getEvent({ data: { id } }) });

export const adminInventoryQuery = (clientId: string) =>
  queryOptions({ queryKey: ["admin", "inventory", clientId], queryFn: () => listInventory({ data: { clientId } }) });

export type OrderFilters = { client?: string; event?: string; status?: string };

export const adminOrdersQuery = (f: OrderFilters) =>
  queryOptions({
    queryKey: ["admin", "orders", f],
    queryFn: () =>
      listOrders({
        data: {
          ...(f.client ? { client: f.client } : {}),
          ...(f.event ? { event: f.event } : {}),
          ...(f.status ? { status: f.status as OrderStatusName } : {}),
        },
      }),
  });

export const adminOrderQuery = (id: string) =>
  queryOptions({ queryKey: ["admin", "order", id], queryFn: () => getOrder({ data: { id } }) });

export const eventOrderLinesQuery = (eventId: string) =>
  queryOptions({ queryKey: ["admin", "event-lines", eventId], queryFn: () => listEventOrders({ data: { eventId } }) });

export const settingsQuery = () => queryOptions({ queryKey: ["admin", "settings"], queryFn: () => getSettings() });

export const peopleQuery = () => queryOptions({ queryKey: ["admin", "people"], queryFn: () => listPeople() });

/** Saves something, shows the outcome and refreshes everything admin-related. */
export function useAdminMutation<TVars>(
  fn: (vars: TVars) => PromiseLike<unknown>,
  opts: { success?: string; extraKeys?: QueryKey[]; onDone?: () => void } = {},
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: TVars) => {
      await fn(vars);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin"] });
      for (const k of opts.extraKeys ?? []) qc.invalidateQueries({ queryKey: k });
      if (opts.success) toast.success(opts.success);
      opts.onDone?.();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
}
