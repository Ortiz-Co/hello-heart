import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isUpcoming, sortEventsByDate } from "@/lib/format";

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

export const clientQuery = (clientId: string) =>
  queryOptions({
    queryKey: ["client", clientId],
    queryFn: () => unwrap(supabase.from("clients").select("*").eq("id", clientId).single()),
  });

export const teamQuery = (clientId: string) =>
  queryOptions({
    queryKey: ["team", clientId],
    queryFn: () =>
      unwrap(supabase.from("team_members").select("*").eq("client_id", clientId).order("name")),
  });

export const billingCodesQuery = (clientId: string) =>
  queryOptions({
    queryKey: ["billing-codes", clientId],
    queryFn: () =>
      unwrap(supabase.from("billing_codes").select("*").eq("client_id", clientId).order("code")),
  });

export const upcomingEventsQuery = (clientId: string) =>
  queryOptions({
    queryKey: ["events", clientId, "upcoming"],
    queryFn: async () => {
      const rows = await unwrap(
        supabase.from("events").select("*").eq("client_id", clientId).eq("archived", false).order("start_date"),
      );
      return sortEventsByDate(rows.filter(isUpcoming));
    },
  });

export const eventQuery = (eventId: string) =>
  queryOptions({
    queryKey: ["event", eventId],
    queryFn: () => maybe(supabase.from("events").select("*").eq("id", eventId).maybeSingle()),
  });

export const eventDocumentsQuery = (eventId: string) =>
  queryOptions({
    queryKey: ["event-documents", eventId],
    queryFn: () =>
      unwrap(supabase.from("event_documents").select("*").eq("event_id", eventId).order("created_at")),
  });

/** The client's visible products; every event offers all of them. */
export const clientItemsQuery = (clientId: string) =>
  queryOptions({
    queryKey: ["client-items", clientId],
    queryFn: async () => {
      const rows = await unwrap(
        supabase.from("inventory_items").select("*").eq("client_id", clientId).eq("active", true),
      );
      return rows.sort((a, b) => a.category.localeCompare(b.category) || a.sort_order - b.sort_order);
    },
  });
