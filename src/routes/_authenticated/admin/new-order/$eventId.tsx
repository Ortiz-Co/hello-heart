import { createFileRoute, notFound, useNavigate, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  CalendarDays,
  ClipboardList,
  FileDown,
  MapPin,
  Minus,
  PackageCheck,
  Plus,
  Search,
  Truck,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ItemImage } from "@/components/app/item-image";
import { EmptyState } from "@/components/app/page-header";
import {
  billingCodesQuery,
  clientQuery,
  eventDocumentsQuery,
  clientItemsQuery,
  eventQuery,
  teamQuery,
} from "@/lib/ordering-queries";
import { cartCount, cartToLines, clampQuantity } from "@/lib/cart";
import { errorMessage, fmtDate, fmtRange, isUpcoming } from "@/lib/format";
import { INVENTORY_BUCKET, itemImageSrc, openDocument, useSignedUrls } from "@/lib/storage";
import { submitOrder } from "@/lib/orders.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin/new-order/$eventId")({
  validateSearch: (s: Record<string, unknown>): { member?: string } => {
    const m = s["member"];
    return typeof m === "string" ? { member: m } : {};
  },
  loader: async ({ context, params }) => {
    const qc = context.queryClient;
    const event = await qc.ensureQueryData(eventQuery(params.eventId));
    if (!event) throw notFound();
    await Promise.all([
      qc.ensureQueryData(clientItemsQuery(event.client_id)),
      qc.ensureQueryData(eventDocumentsQuery(params.eventId)),
      qc.ensureQueryData(teamQuery(event.client_id)),
      qc.ensureQueryData(billingCodesQuery(event.client_id)),
      qc.ensureQueryData(clientQuery(event.client_id)),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Event order \u2014 Admin" },
      { name: "description", content: "Select products and submit a staff event order in the ordering portal." },
      { property: "og:title", content: "Event order \u2014 Admin" },
      { property: "og:description", content: "Select products and submit a staff event order in the ordering portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: EventError,
  notFoundComponent: () => (
    <EmptyState title="Event not found">
      <Link to="/admin/new-order" className="text-link hover:underline">
        Back to new order
      </Link>
    </EmptyState>
  ),
  component: EventOrder,
});

function EventError({ error }: ErrorComponentProps) {
  return <EmptyState title="This event didn't load">{errorMessage(error)}</EmptyState>;
}

function EventOrder() {
  const { eventId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: event } = useSuspenseQuery(eventQuery(eventId));
  const clientId = event?.client_id ?? "";
  const { data: items } = useSuspenseQuery(clientItemsQuery(clientId));
  const { data: docs } = useSuspenseQuery(eventDocumentsQuery(eventId));
  const { data: team } = useSuspenseQuery(teamQuery(clientId));
  const { data: codes } = useSuspenseQuery(billingCodesQuery(clientId));
  const { data: client } = useSuspenseQuery(clientQuery(clientId));
  const { data: signed } = useSignedUrls(INVENTORY_BUCKET, items.map((i) => i.image_path));

  const members = team.filter((m) => m.active);
  const activeCodes = codes.filter((c) => c.active);
  const carriers = [
    ...(client.fedex_account ? [{ id: "fedex" as const, label: "FedEx", account: client.fedex_account }] : []),
    ...(client.ups_account ? [{ id: "ups" as const, label: "UPS", account: client.ups_account }] : []),
  ];

  const [cart, setCart] = useState<Record<string, number>>({});
  const [memberId, setMemberId] = useState(search.member && members.some((m) => m.id === search.member) ? search.member : "");
  const [codeId, setCodeId] = useState("");
  const [carrier, setCarrier] = useState<"fedex" | "ups" | "">(carriers.length === 1 && carriers[0] ? carriers[0].id : "");
  const [notes, setNotes] = useState("");
  const [category, setCategory] = useState<string>("All");
  const [query, setQuery] = useState("");

  const categories = useMemo(() => ["All", ...Array.from(new Set(items.map((i) => i.category)))], [items]);
  const visible = items.filter(
    (i) =>
      (category === "All" || i.category === category) &&
      (query.trim() === "" ||
        `${i.name} ${i.subcategory ?? ""} ${i.description ?? ""}`.toLowerCase().includes(query.trim().toLowerCase())),
  );
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const lines = cartToLines(cart);
  const count = cartCount(cart);
  const upcoming = isUpcoming(event!);

  function setQty(id: string, q: number) {
    const item = byId.get(id);
    if (!item) return;
    setCart((c) => ({ ...c, [id]: clampQuantity(q, item.quantity) }));
  }

  const submit = useServerFn(submitOrder);
  const mutation = useMutation({
    mutationFn: submit,
    onSuccess: (res) => {
      if (!res.ok) {
        toast.error(res.error);
        queryClient.invalidateQueries({ queryKey: ["client-items", clientId] });
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["admin"] });
      queryClient.invalidateQueries({ queryKey: ["client-items", clientId] });
      navigate({ to: "/admin/orders/$orderId", params: { orderId: res.orderId }, search: { placed: true } });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const missing: string[] = [];
  if (!memberId) missing.push("who it's for");
  if (activeCodes.length > 0 && !codeId) missing.push("a billing code");
  if (!carrier) missing.push("a shipping account");
  if (lines.length === 0) missing.push("at least one item");

  function onSubmit() {
    if (missing.length > 0 || !carrier) return;
    mutation.mutate({
      data: {
        eventId,
        teamMemberId: memberId,
        billingCodeId: codeId || null,
        shippingCarrier: carrier,
        notes,
        items: lines,
      },
    });
  }

  if (!event) return null;

  return (
    <div>
      <Link to="/admin/new-order" search={{ client: clientId }} className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" /> Change client or event
      </Link>

      <header className="mb-8">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{client.name} · New order for</p>
        <h1 className="text-4xl font-semibold text-foreground sm:text-5xl">{event.name}</h1>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="size-4" aria-hidden="true" /> {fmtRange(event.start_date, event.end_date, event.date_label)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="size-4" aria-hidden="true" />
            {[event.venue, event.city].filter(Boolean).join(", ") || "Venue TBA"}
          </span>
          {event.booth ? <span>Booth {event.booth}</span> : null}
        </div>
      </header>

      <section aria-labelledby="event-info" className="mb-10 grid gap-4 rounded-xl border border-border bg-card p-6 shadow-soft md:grid-cols-4">
        <h2 id="event-info" className="sr-only">Event information</h2>
        <InfoBlock label="Ship to">
          <p className="whitespace-pre-line">{event.shipping_address || "To be confirmed"}</p>
        </InfoBlock>
        <InfoBlock label="Shipping deadline">
          <p className="font-display text-2xl text-foreground">{fmtDate(event.shipping_deadline)}</p>
        </InfoBlock>
        <InfoBlock label="Required delivery">
          <p className="font-display text-2xl text-foreground">{fmtDate(event.delivery_date)}</p>
        </InfoBlock>
        {event.warehouse_delivery_date ? <InfoBlock label="Required Advanced Warehouse Delivery"><p className="font-display text-2xl text-foreground">{fmtDate(event.warehouse_delivery_date)}</p></InfoBlock> : null}
        <InfoBlock label="Exhibitor kit & documents">
          {docs.length === 0 ? (
            <p className="text-muted-foreground">None yet</p>
          ) : (
            <ul className="grid gap-1">
              {docs.map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 text-left font-medium text-link hover:underline"
                    onClick={() => openDocument(d.file_path).catch((e) => toast.error(errorMessage(e)))}
                  >
                    <FileDown className="size-4 shrink-0" aria-hidden="true" />
                    {d.name}
                    {d.kind === "exhibitor_kit" ? <span className="text-xs text-muted-foreground">(kit)</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </InfoBlock>
        {event.instructions ? (
          <div className="rounded-lg bg-accent/60 p-4 text-sm text-accent-foreground md:col-span-4">
            <p className="mb-1 font-semibold">Event instructions</p>
            <p className="whitespace-pre-line">{event.instructions}</p>
          </div>
        ) : null}
      </section>

      {!upcoming ? (
        <EmptyState title="This event has ended">Orders can only be placed for upcoming events.</EmptyState>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
          <section aria-labelledby="shop">
            <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_260px] sm:items-end">
              <h2 id="shop" className="font-display text-2xl text-foreground">
                Available inventory <span className="text-base text-muted-foreground">({items.length})</span>
              </h2>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input aria-label="Search items" placeholder="Search items" className="pl-9" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
            </div>
            <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Categories">
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="tab"
                  aria-selected={category === c}
                  onClick={() => setCategory(c)}
                  className={cn(
                    "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                    category === c
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  {c}
                </button>
              ))}
            </div>

            {items.length === 0 ? (
              <EmptyState title="No items are offered for this event yet">
                Choose the items to offer on this event's page first.
              </EmptyState>
            ) : visible.length === 0 ? (
              <EmptyState title="No items match your search" />
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {visible.map((item) => {
                  const qty = cart[item.id] ?? 0;
                  const out = item.quantity <= 0;
                  return (
                    <li
                      key={item.id}
                      className={cn(
                        "flex flex-col overflow-hidden rounded-xl border bg-card shadow-soft transition-shadow",
                        qty > 0 ? "border-primary ring-1 ring-primary" : "border-border",
                      )}
                    >
                      <ItemImage src={itemImageSrc(item, signed)} alt={item.name} soldOut={out} className="aspect-[4/3] border-b border-border" />
                      <div className="flex flex-1 flex-col p-4">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          {item.subcategory ?? item.category}
                        </p>
                        <p className="mt-0.5 font-semibold leading-snug text-foreground">{item.name}</p>
                        {item.description ? (
                          <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">{item.description}</p>
                        ) : null}
                        <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                          <span className={cn("text-sm", out ? "text-destructive" : "text-muted-foreground")}>
                            {out ? "Out of stock" : `${item.quantity} available`}
                          </span>
                          {out ? null : qty === 0 ? (
                            <Button size="sm" variant="outline" onClick={() => setQty(item.id, 1)} aria-label={`Add ${item.name}`}>
                              <Plus /> Add
                            </Button>
                          ) : (
                            <QtyStepper
                              name={item.name}
                              value={qty}
                              max={item.quantity}
                              onChange={(v) => setQty(item.id, v)}
                            />
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <aside className="lg:sticky lg:top-24 lg:self-start" aria-labelledby="order-summary">
            <div className="rounded-xl border border-border bg-card shadow-soft">
              <div className="flex items-center justify-between border-b border-border px-5 py-4">
                <h2 id="order-summary" className="flex items-center gap-2 font-display text-xl text-foreground">
                  <ClipboardList className="size-5 text-foreground" aria-hidden="true" /> Order
                </h2>
                <span className="text-sm text-muted-foreground">{count} {count === 1 ? "item" : "items"}</span>
              </div>

              <div className="grid gap-5 p-5">
                {lines.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Add items from the inventory to start the order.</p>
                ) : (
                  <ul className="grid gap-2">
                    {lines.map((l) => {
                      const item = byId.get(l.itemId);
                      if (!item) return null;
                      return (
                        <li key={l.itemId} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 text-sm">
                          <span className="truncate text-foreground">{item.name}</span>
                          <span className="font-semibold tabular-nums">× {l.quantity}</span>
                          <button
                            type="button"
                            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                            onClick={() => setQty(l.itemId, 0)}
                            aria-label={`Remove ${item.name}`}
                          >
                            <X className="size-4" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <div className="grid gap-1.5">
                  <Label htmlFor="order-member">Ordering for (team member)</Label>
                  <Select value={memberId} onValueChange={setMemberId}>
                    <SelectTrigger id="order-member">
                      <SelectValue placeholder="Select a team member" />
                    </SelectTrigger>
                    <SelectContent>
                      {members.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {activeCodes.length > 0 ? (
                  <div className="grid gap-1.5">
                    <Label htmlFor="billing-code">Billing code / bill-to account</Label>
                    <Select value={codeId} onValueChange={setCodeId}>
                      <SelectTrigger id="billing-code">
                        <SelectValue placeholder="Select a billing code" />
                      </SelectTrigger>
                      <SelectContent>
                        {activeCodes.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.code}
                            {c.description ? ` — ${c.description}` : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}

                <fieldset className="grid gap-2">
                  <legend className="mb-1.5 text-sm font-medium">Ship using</legend>
                  {carriers.length === 0 ? (
                    <p className="text-sm text-destructive">
                      No FedEx or UPS account is on file. Add one on the client's profile.
                    </p>
                  ) : (
                    <RadioGroup value={carrier} onValueChange={(v) => setCarrier(v === "ups" ? "ups" : "fedex")}>
                      {carriers.map((c) => (
                        <Label
                          key={c.id}
                          htmlFor={`carrier-${c.id}`}
                          className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3 font-normal has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent/50"
                        >
                          <RadioGroupItem id={`carrier-${c.id}`} value={c.id} />
                          <Truck className="size-4 text-muted-foreground" aria-hidden="true" />
                          <span className="font-semibold">{c.label}</span>
                          <span className="ml-auto font-mono text-xs text-muted-foreground">#{c.account}</span>
                        </Label>
                      ))}
                    </RadioGroup>
                  )}
                </fieldset>

                <div className="grid gap-1.5">
                  <Label htmlFor="notes">Notes &amp; special instructions</Label>
                  <Textarea
                    id="notes"
                    rows={3}
                    placeholder="Booth number, contact on site, anything we should know…"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>

                <Button size="lg" className="w-full shadow-lift" disabled={missing.length > 0 || mutation.isPending} onClick={onSubmit}>
                  <PackageCheck /> {mutation.isPending ? "Placing…" : "Place order"}
                </Button>
                {missing.length > 0 ? (
                  <p className="text-center text-xs text-muted-foreground">Still needed: {missing.join(", ")}.</p>
                ) : null}
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

function InfoBlock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 text-sm">
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}

function QtyStepper({ name, value, max, onChange }: { name: string; value: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center rounded-md border border-input">
      <button type="button" className="p-1.5 hover:bg-muted" onClick={() => onChange(value - 1)} aria-label={`Fewer ${name}`}>
        <Minus className="size-3.5" />
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={max}
        value={value}
        aria-label={`Quantity of ${name}`}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-12 border-x border-input bg-transparent py-1 text-center text-sm tabular-nums outline-hidden [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button
        type="button"
        className="p-1.5 hover:bg-muted disabled:opacity-40"
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        aria-label={`More ${name}`}
      >
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}
