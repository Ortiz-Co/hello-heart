import { useAdminCompany } from "@/hooks/use-admin-company";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { EmptyState, PageHeader } from "@/components/app/page-header";
import { EventForm, emptyEvent, toEventPatch } from "@/components/app/event-form";
import { adminClientsQuery, adminEventsQuery, useAdminMutation } from "@/lib/admin-queries";
import { errorMessage, fmtDate, fmtRange, isUpcoming, sortEventsByDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin/events/")({
  validateSearch: (s: Record<string, unknown>): { q?: string } => typeof s["q"] === "string" && s["q"] ? { q: s["q"] } : {},
  head: () => ({
    meta: [
      { title: "Events \u2014 Admin" },
      { name: "description", content: "Manage event schedules, shipping details and exhibitor kits in the ordering portal." },
      { property: "og:title", content: "Events \u2014 Admin" },
      { property: "og:description", content: "Manage event schedules, shipping details and exhibitor kits in the ordering portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(adminEventsQuery()),
      context.queryClient.ensureQueryData(adminClientsQuery()),
    ]);
  },
  component: Events,
});

function Events() {
  const company = useAdminCompany();
  const { data: events } = useSuspenseQuery(adminEventsQuery(company?.id));
  const navigate = Route.useNavigate();
  const { q = "" } = Route.useSearch();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const clientId = company?.id ?? "";
  const [showPast, setShowPast] = useState(false);
  const [busy, setBusy] = useState(false);
  const removeEvent = useAdminMutation(
    (id: string) => supabase.from("events").update({ archived: true }).eq("id", id),
    { success: "Event removed. Existing orders were kept.", extraKeys: [["events"], ["shop", "catalog"], ["shop", "event"]] },
  );

  const search = q.trim().toLowerCase();
  const list = sortEventsByDate(events).filter((e) => (showPast ? !isUpcoming(e) : isUpcoming(e)) && (!search || [e.name, e.city, e.venue].some((value) => value?.toLowerCase().includes(search))));
  if (showPast) list.reverse();

  return (
    <div>
      <PageHeader
        title="Events"
        description="Shows, dates, shipping details and exhibitor kits. Every event offers the client's full inventory."
        actions={
          <Dialog
            open={open}
            onOpenChange={(o) => {
              if (busy) return;
              setOpen(o);
            }}
          >
            <DialogTrigger asChild>
              <Button>
                <Plus /> New event
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-xl">
              <DialogHeader>
                <DialogTitle>New event</DialogTitle>
              </DialogHeader>
              <div className="grid gap-1.5">
                <p className="text-sm font-medium">Client</p>
                <p className="font-medium">{company?.name}</p>
              </div>
              <EventForm
                compact
                initial={emptyEvent}
                submitLabel={busy ? "Creating…" : "Create event"}
                busy={busy || !clientId}
                onSubmit={async (v) => {
                  setBusy(true);
                  const { data, error } = await supabase
                    .from("events")
                    .insert({ ...toEventPatch(v), client_id: clientId })
                    .select("id")
                    .single();
                  if (error) {
                    setBusy(false);
                    toast.error(errorMessage(error));
                    return;
                  }
                  setBusy(false);
                  await qc.invalidateQueries({ queryKey: ["admin"] });
                  setOpen(false);
                  navigate({ to: "/admin/events/$eventId", params: { eventId: data.id } });
                }}
              />
            </DialogContent>
          </Dialog>
        }
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="inline-flex self-start rounded-lg border border-border bg-card p-1">
        {[
          { label: "Upcoming", past: false },
          { label: "Past", past: true },
        ].map((t) => (
          <button
            key={t.label}
            type="button"
            onClick={() => setShowPast(t.past)}
            aria-pressed={showPast === t.past}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium",
              showPast === t.past ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="flex min-w-0 items-center gap-2">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input type="search" aria-label="Search events" placeholder="Search name, city or venue…" className="pl-9" value={q} onChange={(e) => navigate({ to: ".", search: (prev) => ({ ...prev, q: e.target.value }), replace: true })} />
        </div>
        {q ? <Button variant="ghost" size="sm" onClick={() => navigate({ to: ".", search: (prev) => ({ ...prev, q: "" }), replace: true })}>Clear</Button> : null}
      </div>
      </div>
      {list.length === 0 ? (
        <EmptyState title={search ? "No matching events" : showPast ? "No past events" : "No upcoming events"}>{search ? "Try another name, city or venue, or clear your search." : null}</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-soft">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-5 py-3 font-semibold">Event</th>
                <th className="px-5 py-3 font-semibold">Client</th>
                <th className="px-5 py-3 font-semibold">Dates</th>
                <th className="px-5 py-3 font-semibold">Ship by</th>
                <th className="px-5 py-3 text-right font-semibold">Orders</th>
                <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {list.map((e) => (
                <tr key={e.id} className="border-t border-border hover:bg-muted/30">
                  <td className="px-5 py-3">
                    <Link to="/admin/events/$eventId" params={{ eventId: e.id }} className="font-semibold text-foreground hover:text-link">
                      {e.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">{[e.venue, e.city].filter(Boolean).join(", ") || "—"}</p>
                  </td>
                  <td className="px-5 py-3">{e.client?.name}</td>
                  <td className="px-5 py-3 text-muted-foreground">{fmtRange(e.start_date, e.end_date, e.date_label)}</td>
                  <td className="px-5 py-3 text-muted-foreground">{fmtDate(e.shipping_deadline)}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{e.orders[0]?.count ?? 0}</td>
                  <td className="px-5 py-3 text-right"><div className="flex items-center justify-end gap-2"><Button asChild variant="outline" size="sm"><Link to="/admin/events/$eventId" params={{ eventId: e.id }} search={{ tab: "details", ...(company ? { client: company.id } : {}) }} aria-label={`Edit event ${e.name}`}><Pencil /> Edit</Link></Button><Button variant="ghost" size="icon" aria-label={`Remove event ${e.name}`} disabled={removeEvent.isPending} onClick={() => { if (window.confirm(`Remove ${e.name}? It will disappear from event lists and the shop. Existing orders will be kept.`)) removeEvent.mutate(e.id); }}><Trash2 /></Button></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
