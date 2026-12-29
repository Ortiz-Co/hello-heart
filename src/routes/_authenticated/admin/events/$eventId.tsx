import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery, useQuery } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { ArrowLeft, Boxes, FileDown, Search, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { ItemImage } from "@/components/app/item-image";
import { EventForm, toEventPatch, toEventValues } from "@/components/app/event-form";
import { EventInvoices } from "@/components/app/event-invoices";
import { adminEventQuery, eventOrderLinesQuery, useAdminMutation } from "@/lib/admin-queries";
import { clientItemsQuery } from "@/lib/ordering-queries";
import { errorMessage, fmtDate, fmtRange, isUpcoming } from "@/lib/format";
import { DOCS_BUCKET, INVENTORY_BUCKET, itemImageSrc, openDocument, safeFileName, useSignedUrls } from "@/lib/storage";

export const Route = createFileRoute("/_authenticated/admin/events/$eventId")({
  validateSearch: (s: Record<string, unknown>): { tab?: string } => typeof s["tab"] === "string" ? { tab: s["tab"] } : {},
  head: () => ({
    meta: [
      { title: "Event \u2014 Admin" },
      { name: "description", content: "Review event details, documents and products in the ordering portal." },
      { property: "og:title", content: "Event \u2014 Admin" },
      { property: "og:description", content: "Review event details, documents and products in the ordering portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context, params }) => {
    const ev = await context.queryClient.ensureQueryData(adminEventQuery(params.eventId));
    if (!ev) throw notFound();
  },
  errorComponent: () => <EmptyState title="This event didn't load" />,
  notFoundComponent: () => <EmptyState title="Event not found" />,
  component: AdminEvent,
});

function AdminEvent() {
  const { eventId } = Route.useParams();
  const { tab } = Route.useSearch();
  const { data: ev } = useSuspenseQuery(adminEventQuery(eventId));
  const navigate = Route.useNavigate();
  const removeEvent = useAdminMutation(
    (_: void) => supabase.from("events").update({ archived: true }).eq("id", eventId),
    { success: "Event removed. Existing orders were kept.", extraKeys: [["events"], ["shop", "catalog"], ["shop", "event"]], onDone: () => navigate({ to: "/admin/events" }) },
  );
  const save = useAdminMutation(
    (v: ReturnType<typeof toEventPatch>) => supabase.from("events").update(v).eq("id", eventId),
    { success: "Event saved", extraKeys: [["event", eventId], ["events"], ["shop", "catalog"], ["shop", "event", eventId]] },
  );
  if (!ev) return null;
  return (
    <div>
      <Link to="/admin/events" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" /> Events
      </Link>
      <PageHeader
        eyebrow={ev.client?.name ?? "Event"}
        title={ev.name}
        description={`${fmtRange(ev.start_date, ev.end_date, ev.date_label)} · ${[ev.venue, ev.city].filter(Boolean).join(", ") || "Venue TBA"}`}
        actions={!ev.archived ? <Button variant="outline" disabled={removeEvent.isPending} onClick={() => { if (window.confirm(`Remove ${ev.name}? It will disappear from event lists and the shop. Existing orders will be kept.`)) removeEvent.mutate(); }}><Trash2 />{removeEvent.isPending ? "Removing…" : "Remove event"}</Button> : undefined}
      />
      {ev.archived ? <p className="mb-5 rounded-lg border border-border bg-muted p-4 text-sm">This event was removed. Its existing orders and files are retained.</p> : null}
      <Tabs value={tab && ["items", "details", "docs", "orders", "invoices"].includes(tab) ? tab : "items"} onValueChange={(value) => navigate({ to: ".", search: (prev) => ({ ...prev, tab: value }), replace: true })}>
        <TabsList className="mb-6">
          <TabsTrigger value="items">Products</TabsTrigger>
          <TabsTrigger value="details">Details & shipping</TabsTrigger>
          <TabsTrigger value="docs">Documents ({ev.event_documents.length})</TabsTrigger>
          <TabsTrigger value="orders">Orders</TabsTrigger>
          {!isUpcoming({ ...ev, archived: false }) ? <TabsTrigger value="invoices">Post-show invoices</TabsTrigger> : null}
        </TabsList>
        <TabsContent value="items">
          {ev.client ? (
            <EventProducts clientId={ev.client.id} />
          ) : null}
        </TabsContent>
        <TabsContent value="details">
          <div className="max-w-3xl rounded-xl border border-border bg-card p-6 shadow-soft">
            <EventForm initial={toEventValues(ev)} submitLabel="Save event" busy={save.isPending} onSubmit={(v) => save.mutate(toEventPatch(v))} />
          </div>
        </TabsContent>
        <TabsContent value="docs">
          <Documents eventId={eventId} docs={ev.event_documents} />
        </TabsContent>
        <TabsContent value="orders">
          <EventOrders eventId={eventId} />
        </TabsContent>
        {!isUpcoming({ ...ev, archived: false }) ? <TabsContent value="invoices"><EventInvoices eventId={eventId} /></TabsContent> : null}
      </Tabs>
    </div>
  );
}

function EventProducts({ clientId }: { clientId: string }) {
  const { data: items = [], isLoading } = useQuery(clientItemsQuery(clientId));
  const { data: signed } = useSignedUrls(INVENTORY_BUCKET, items.map((i) => i.image_path));
  const [q, setQ] = useState("");

  const filtered = items.filter((i) => `${i.name} ${i.subcategory ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  const groups = useMemo(() => {
    const m = new Map<string, typeof filtered>();
    for (const i of filtered) m.set(i.category, [...(m.get(i.category) ?? []), i]);
    return [...m.entries()];
  }, [filtered]);

  return (
    <div>
      <div className="mb-6 grid gap-4 rounded-xl border border-dashed border-border bg-card p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <p className="min-w-0 text-sm text-muted-foreground">
          Every event offers the client's full inventory. Upload the sheet, change quantities or hide products on the Inventory page.
        </p>
        <Button asChild variant="outline" className="shrink-0">
          <Link to="/admin/inventory" search={{ client: clientId }}>
            <Boxes /> Open inventory
          </Link>
        </Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading products…</p>
      ) : items.length === 0 ? (
        <EmptyState title="No products yet">Upload the client's inventory sheet on the Inventory page.</EmptyState>
      ) : (
        <>
          <div className="mb-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <p className="text-sm text-muted-foreground">
              <strong className="text-foreground">{items.length}</strong> products in the shop.
            </p>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input aria-label="Filter products" placeholder="Filter products" className="w-56 pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-8">
            {groups.map(([cat, list]) => (
              <section key={cat}>
                <h3 className="mb-3 border-b border-border pb-2 font-display text-xl">
                  {cat} <span className="text-sm text-muted-foreground">({list.length})</span>
                </h3>
                <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {list.map((i) => (
                    <li key={i.id} className="grid grid-cols-[48px_minmax(0,1fr)] items-center gap-3 rounded-lg border border-border bg-card p-2">
                      <ItemImage src={itemImageSrc(i, signed)} alt="" className="size-12 rounded" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{i.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {i.subcategory ?? i.category} ·{" "}
                          {i.quantity <= 0 ? <span className="font-semibold text-destructive">Out of stock</span> : `${i.quantity} on hand`}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Documents({
  eventId,
  docs,
}: {
  eventId: string;
  docs: { id: string; name: string; kind: string; file_path: string; created_at: string }[];
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<"exhibitor_kit" | "document">("exhibitor_kit");
  const [busy, setBusy] = useState(false);
  const refresh = useAdminMutation(async (_: void) => ({ error: null }), { extraKeys: [["event-documents", eventId]] });
  const remove = useAdminMutation(
    async (d: { id: string; file_path: string }) => {
      await supabase.storage.from(DOCS_BUCKET).remove([d.file_path]);
      return supabase.from("event_documents").delete().eq("id", d.id);
    },
    { success: "Document removed", extraKeys: [["event-documents", eventId]] },
  );

  async function upload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    try {
      for (const f of Array.from(files)) {
        const path = `${eventId}/${crypto.randomUUID()}-${safeFileName(f.name)}`;
        const up = await supabase.storage.from(DOCS_BUCKET).upload(path, f, { contentType: f.type || undefined });
        if (up.error) throw up.error;
        const ins = await supabase.from("event_documents").insert({ event_id: eventId, name: f.name, kind, file_path: path });
        if (ins.error) throw ins.error;
      }
      toast.success("Uploaded");
      refresh.mutate();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="max-w-3xl">
      <div className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-dashed border-border bg-card p-5">
        <div className="grid gap-1.5">
          <Label htmlFor="doc-kind">Type</Label>
          <Select value={kind} onValueChange={(v) => setKind(v === "document" ? "document" : "exhibitor_kit")}>
            <SelectTrigger id="doc-kind" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="exhibitor_kit">Exhibitor kit</SelectItem>
              <SelectItem value="document">Other document</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <input ref={fileRef} type="file" multiple className="sr-only" id="doc-file" onChange={(e) => upload(e.target.files)} />
        <Button onClick={() => fileRef.current?.click()} disabled={busy}>
          <Upload /> {busy ? "Uploading…" : "Upload files"}
        </Button>
      </div>
      {docs.length === 0 ? (
        <EmptyState title="No documents yet">Upload the exhibitor kit so the client can download it.</EmptyState>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-soft">
          {docs.map((d) => (
            <li key={d.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{d.name}</p>
                <p className="text-xs text-muted-foreground">
                  {d.kind === "exhibitor_kit" ? "Exhibitor kit" : "Document"} · {fmtDate(d.created_at)}
                </p>
              </div>
              <Button variant="ghost" size="icon" aria-label={`Download ${d.name}`} onClick={() => openDocument(d.file_path).catch((e) => toast.error(errorMessage(e)))}>
                <FileDown />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Delete ${d.name}`}
                onClick={() => window.confirm(`Delete ${d.name}?`) && remove.mutate(d)}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function EventOrders({ eventId }: { eventId: string }) {
  const { data: orders = [], isLoading } = useQuery(eventOrderLinesQuery(eventId));
  if (isLoading) return <p className="text-sm text-muted-foreground">Loading orders…</p>;
  const live = orders.filter((o) => o.status !== "cancelled");
  const totals = new Map<string, { name: string; qty: number }>();
  for (const o of live)
    for (const l of o.order_items) {
      const key = l.item_id ?? l.item_name;
      const t = totals.get(key) ?? { name: l.item_name, qty: 0 };
      t.qty += l.quantity;
      totals.set(key, t);
    }
  if (orders.length === 0) return <EmptyState title="No orders for this event yet" />;
  return (
    <div className="grid gap-8 xl:grid-cols-2">
      <section>
        <h3 className="mb-3 font-display text-xl">Quantities ordered</h3>
        <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-soft">
          {[...totals.values()]
            .sort((a, b) => b.qty - a.qty)
            .map((t) => (
              <li key={t.name} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 px-4 py-2.5 text-sm">
                <span className="truncate">{t.name}</span>
                <span className="font-semibold tabular-nums">{t.qty}</span>
              </li>
            ))}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">Cancelled orders are not counted.</p>
      </section>
      <section>
        <h3 className="mb-3 font-display text-xl">Orders ({orders.length})</h3>
        <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-soft">
          {orders.map((o) => (
            <li key={o.id}>
              <Link to="/admin/orders/$orderId" params={{ orderId: o.id }} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 hover:bg-muted/40">
                <span className="min-w-0 truncate text-sm">
                  <span className="font-mono text-muted-foreground">#{o.order_number}</span> {o.team_member_name} ·{" "}
                  {o.order_items.reduce((s, l) => s + l.quantity, 0)} items
                </span>
                <StatusBadge status={o.status} />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
