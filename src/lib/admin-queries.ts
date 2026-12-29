import { queryOptions, useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { errorMessage } from "@/lib/format";

async function unwrap<R extends { data: unknown; error: unknown }>(p: PromiseLike<R>): Promise<NonNullable<R["data"]>> {
  const { data, error } = await p;
  if (error) throw error;
  if (data === null || data === undefined) throw new Error("Not found");
  return data as NonNullable<R["data"]>;
}

async function maybe<R extends { data: unknown; error: unknown }>(p: PromiseLike<R>): Promise<R["data"]> {
  const { data, error } = await p;
  if (error) throw error;
  return data;
}

export const adminClientsQuery = () =>
  queryOptions({
    queryKey: ["admin", "clients"],
    queryFn: () =>
      unwrap(
        supabase
          .from("clients")
          .select("*, team_members(count), events(count), inventory_items(count)")
          .order("name"),
      ),
  });

export function fetchAdminClient(id: string) {
  return maybe(
    supabase
      .from("clients")
      .select("*, team_members(*), billing_codes(*)")
      .eq("id", id)
      .maybeSingle(),
  );
}
export type AdminClient = NonNullable<Awaited<ReturnType<typeof fetchAdminClient>>>;

export const adminClientQuery = (id: string) =>
  queryOptions({ queryKey: ["admin", "client", id], queryFn: () => fetchAdminClient(id) });

export const adminEventsQuery = (clientId?: string) =>
  queryOptions({
    queryKey: ["admin", "events", clientId],
    queryFn: () => {
      let q = supabase.from("events").select("*, client:clients(name), orders(count)").eq("archived", false).order("start_date", { ascending: true });
      if (clientId) q = q.eq("client_id", clientId);
      return unwrap(q);
    },
  });

export const adminEventQuery = (id: string) =>
  queryOptions({
    queryKey: ["admin", "event", id],
    queryFn: () =>
      maybe(
        supabase
          .from("events")
          .select("*, client:clients(id, name), event_documents(*)")
          .eq("id", id)
          .maybeSingle(),
      ),
  });

export const adminInventoryQuery = (clientId: string) =>
  queryOptions({
    queryKey: ["admin", "inventory", clientId],
    queryFn: () =>
      unwrap(
        supabase
          .from("inventory_items")
          .select("*, inventory_internal_notes(notes)")
          .eq("client_id", clientId)
          .order("category")
          .order("sort_order"),
      ),
  });

export type OrderFilters = { client?: string; event?: string; status?: string };

export const adminOrdersQuery = (f: OrderFilters) =>
  queryOptions({
    queryKey: ["admin", "orders", f],
    queryFn: () => {
      let q = supabase
        .from("orders")
        .select("*, client:clients(name), event:events(name, start_date, end_date), order_items(quantity)")
        .order("created_at", { ascending: false })
        .limit(500);
      if (f.client) q = q.eq("client_id", f.client);
      if (f.event) q = q.eq("event_id", f.event);
      if (f.status) q = q.eq("status", f.status as "submitted");
      return unwrap(q);
    },
  });

export const adminOrderQuery = (id: string) =>
  queryOptions({
    queryKey: ["admin", "order", id],
    queryFn: () =>
      maybe(
        supabase
          .from("orders")
          .select("*, event:events(*), order_items(*), client:clients(id, name)")
          .eq("id", id)
          .maybeSingle(),
      ),
  });

export const eventOrderLinesQuery = (eventId: string) =>
  queryOptions({
    queryKey: ["admin", "event-lines", eventId],
    queryFn: () =>
      unwrap(
        supabase
          .from("orders")
          .select("id, order_number, status, team_member_name, created_at, order_items(item_id, item_name, quantity)")
          .eq("event_id", eventId)
          .order("created_at", { ascending: false }),
      ),
  });

export const settingsQuery = () =>
  queryOptions({
    queryKey: ["admin", "settings"],
    queryFn: async () => {
      const [group, invites] = await Promise.all([
        unwrap(supabase.from("admin_groups").select("id, name, code, events_email").maybeSingle()),
        unwrap(supabase.from("staff_invites").select("*").order("created_at")),
      ]);
      return { group, invites };
    },
  });

/** Runs a database write, shows the outcome and refreshes everything admin-related. */
export function useAdminMutation<TVars>(
  fn: (vars: TVars) => PromiseLike<{ error: unknown }>,
  opts: { success?: string; extraKeys?: QueryKey[]; onDone?: () => void } = {},
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: TVars) => {
      const { error } = await fn(vars);
      if (error) throw error;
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
