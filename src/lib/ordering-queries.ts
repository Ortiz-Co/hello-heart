import { queryOptions } from "@tanstack/react-query";
import { getCompany, getEvent, listEventDocuments, listEvents, listInventory } from "@/lib/admin.functions";
import { isUpcoming, sortEventsByDate } from "@/lib/format";

async function company(id: string) {
  const found = await getCompany({ data: { id } });
  if (!found) throw new Error("Not found");
  return found;
}

export const clientQuery = (clientId: string) =>
  queryOptions({ queryKey: ["client", clientId], queryFn: () => company(clientId) });

export const teamQuery = (clientId: string) =>
  queryOptions({
    queryKey: ["team", clientId],
    queryFn: async () => (await company(clientId)).team_members.sort((a, b) => a.name.localeCompare(b.name)),
  });

export const billingCodesQuery = (clientId: string) =>
  queryOptions({
    queryKey: ["billing-codes", clientId],
    queryFn: async () => (await company(clientId)).billing_codes.sort((a, b) => a.code.localeCompare(b.code)),
  });

export const upcomingEventsQuery = (clientId: string) =>
  queryOptions({
    queryKey: ["events", clientId, "upcoming"],
    queryFn: async () => sortEventsByDate((await listEvents({ data: { clientId } })).filter(isUpcoming)),
  });

export const eventQuery = (eventId: string) =>
  queryOptions({ queryKey: ["event", eventId], queryFn: () => getEvent({ data: { id: eventId } }) });

export const eventDocumentsQuery = (eventId: string) =>
  queryOptions({ queryKey: ["event-documents", eventId], queryFn: () => listEventDocuments({ data: { eventId } }) });

/** The client's visible products; every event offers all of them. */
export const clientItemsQuery = (clientId: string) =>
  queryOptions({
    queryKey: ["client-items", clientId],
    queryFn: async () =>
      (await listInventory({ data: { clientId } }))
        .filter((i) => i.active)
        .sort((a, b) => a.category.localeCompare(b.category) || a.sort_order - b.sort_order),
  });
