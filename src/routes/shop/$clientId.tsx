import { createFileRoute, Link, notFound, redirect, useHydrated, useNavigate, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { z } from "zod";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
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
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ItemImage } from "@/components/app/item-image";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { EventPicker } from "@/components/app/event-picker";
import { ShopDocumentUpload } from "@/components/app/shop-document-upload";
import { setShopUser } from "@/lib/shop-user";
import { EmptyState } from "@/components/app/page-header";
import { shopAccessQuery, shopCatalogQuery, shopEventQuery } from "@/lib/shop-queries";
import { ShopCodeForm } from "@/components/app/shop-code-form";
import { getShopCart, saveShopCart, submitShopOrder, unlockShop } from "@/lib/shop.functions";
import { readShopPass, saveShopPass, shouldEnterShopCode } from "@/lib/shop-pass";
import { cartCount, cartToLines, clampQuantity, itemsNotOffered, itemsOverStock, restoreCart } from "@/lib/cart";
import { errorMessage, fmtDate, fmtRange, sortEventsByDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { emptyWarehouseAddress, isWarehouseAddressComplete, type WarehouseAddress } from "@/lib/warehouse-address";
import { paymentMemberLabel } from "@/lib/shop-payment";
import { isAdditionalLaborComplete, type AdditionalLaborChoice } from "@/lib/additional-labor";
import type { ShopAccess, ShopItem } from "@/lib/shop-types";
import { shopAddress, shopClientId } from "@/lib/shop-address";

// Category and search live in the URL so tabs and search work as plain links/forms even before the page is interactive.
const shopSearchSchema = z.object({
  cat: z.string().default("").catch(""),
  q: z.string().default("").catch(""),
  fresh: z.boolean().optional().catch(false),
});

export const Route = createFileRoute("/shop/$clientId")({
  params: {
    parse: (raw) => ({ clientId: shopClientId(raw.clientId) ?? raw.clientId }),
    stringify: (params) => ({ clientId: shopAddress(params.clientId) }),
  },
  validateSearch: shopSearchSchema,
  loaderDeps: ({ search }) => ({ fresh: search.fresh ?? false }),
  loader: async ({ context, params, deps, location }) => {
    if (!z.string().uuid().safeParse(params.clientId).success) throw notFound();
    if (location.pathname.split("/")[2] !== shopAddress(params.clientId)) {
      throw redirect({ to: "/shop/$clientId", params: { clientId: params.clientId }, search: shopSearchSchema.parse(location.search), replace: true, statusCode: 301 });
    }
    const access = await context.queryClient.ensureQueryData(shopAccessQuery(params.clientId));
    if (!access) throw notFound();
    if (shouldEnterShopCode(access.unlocked, deps.fresh)) return { name: access.name };
    const catalog = await context.queryClient.ensureQueryData(shopCatalogQuery(params.clientId));
    if (!catalog) throw notFound();
    return { name: catalog.client.name };
  },
  head: ({ loaderData }) => {
    const title = loaderData ? `Shop — ${loaderData.name}` : "Shop";
    const description = "Browse exhibits, banners, giveaways and tech, then send your order for your next show.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  errorComponent: ({ error }: ErrorComponentProps) => (
    <EmptyState title="The shop didn't load">{errorMessage(error)}</EmptyState>
  ),
  notFoundComponent: () => <EmptyState title="Company not found" />,
  pendingComponent: ShopSkeleton,
  pendingMs: 200,
  component: ShopGate,
});

function ShopGate() {
  const { clientId } = Route.useParams();
  const { fresh } = Route.useSearch();
  const { data: access } = useSuspenseQuery(shopAccessQuery(clientId));
  if (!access) return <EmptyState title="Company not found" />;
  return shouldEnterShopCode(access.unlocked, fresh ?? false) ? <EnterCode clientId={clientId} access={access} /> : <Shop />;
}

function EnterCode({ clientId, access }: { clientId: string; access: ShopAccess }) {
  const router = useRouter();
  const navigate = useNavigate({ from: Route.fullPath });
  const queryClient = useQueryClient();
  const [tries, setTries] = useState(0);
  const unlock = useServerFn(unlockShop);
  const mutation = useMutation({
    mutationFn: unlock,
    onSuccess: async (res) => {
      if (!res.ok) {
        setTries((n) => n + 1);
        return;
      }
      saveShopPass(clientId, res.pass);
      const next: ShopAccess = { ...access, unlocked: true };
      queryClient.setQueryData(shopAccessQuery(clientId).queryKey, () => next);
      await navigate({ search: (prev) => ({ cat: prev.cat, q: prev.q }), replace: true });
      await router.invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <ShopCodeForm
      key={tries}
      eyebrow={`Shop ${access.name}`}
      pending={mutation.isPending}
      wrong={tries > 0}
      locked={mutation.data?.ok === false && mutation.data.locked}
      onCode={(code) => mutation.mutate({ data: { clientId, code } })}
    />
  );
}

type Step = "start" | "browse" | "form";

type Placed = { number: number; eventName: string; memberName: string; lines: { name: string; quantity: number }[] };

function Shop() {
  const { clientId } = Route.useParams();
  const queryClient = useQueryClient();
  const { data: catalog } = useSuspenseQuery(shopCatalogQuery(clientId));
  const items = catalog?.items ?? [];
  const members = catalog?.team ?? [];
  const events = useMemo(() => sortEventsByDate(catalog?.events ?? []), [catalog?.events]);
  const codes = catalog?.billing_codes ?? [];
  const carriers = catalog?.carriers ?? [];

  const [step, setStep] = useState<Step>("start");
  const [orderOpen, setOrderOpen] = useState(false);
  const [cart, setCart] = useState<Record<string, number>>({});
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const [query, setQuery] = useState(search.q);
  const [memberId, setMemberId] = useState("");
  const [eventId, setEventId] = useState("");
  const [codeId, setCodeId] = useState("");
  const [carrier, setCarrier] = useState<"fedex" | "ups" | "">(carriers.length === 1 && carriers[0] ? carriers[0].id : "");
  const [warehouseAddress, setWarehouseAddress] = useState<WarehouseAddress>({ ...emptyWarehouseAddress });
  const [paymentMemberId, setPaymentMemberId] = useState("");
  const [notes, setNotes] = useState("");
  const [laborChoice, setLaborChoice] = useState<AdditionalLaborChoice>("");
  const [laborComment, setLaborComment] = useState("");
  const [placed, setPlaced] = useState<Placed | null>(null);

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const categories = useMemo(() => ["All", ...Array.from(new Set(items.map((i) => i.category)))], [items]);
  const category = search.cat && categories.includes(search.cat) ? search.cat : "All";
  const event = events.find((e) => e.id === eventId);
  const member = members.find((m) => m.id === memberId);
  const eventItems = items;
  const visible = eventItems.filter(
    (i) =>
      (category === "All" || i.category === category) &&
      (query.trim() === "" ||
        `${i.name} ${i.subcategory ?? ""} ${i.description ?? ""}`.toLowerCase().includes(query.trim().toLowerCase())),
  );
  const lines = cartToLines(cart);
  const count = cartCount(cart);
  const notOffered = itemsNotOffered(lines, [...byId.keys()]);
  const overStock = itemsOverStock(lines, items);
  const { data: eventDetail } = useQuery({ ...shopEventQuery(clientId, eventId), enabled: !!eventId });

  // Each team member's cart is saved until they submit, so switching names or leaving keeps it.
  const hydrated = useHydrated();
  const loadCart = useServerFn(getShopCart);
  const storeCart = useServerFn(saveShopCart);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [cartLoading, setCartLoading] = useState(false);
  const currentMember = useRef("");
  const pendingSave = useRef<{ timer: ReturnType<typeof setTimeout>; run: () => void } | null>(null);

  function cancelPendingSave() {
    if (pendingSave.current) clearTimeout(pendingSave.current.timer);
    pendingSave.current = null;
  }

  function flushPendingSave() {
    const pending = pendingSave.current;
    cancelPendingSave();
    pending?.run();
  }

  useEffect(() => {
    if (!memberId || loadedFor !== memberId) return;
    const snapshot = { teamMemberId: memberId, eventId: eventId || null, items: cart };
    const run = () => {
      storeCart({ data: { clientId, ...snapshot, pass: readShopPass(clientId) } }).catch((e) =>
        console.error("saving cart failed", e),
      );
    };
    cancelPendingSave();
    pendingSave.current = { timer: setTimeout(() => {
      pendingSave.current = null;
      run();
    }, 400), run };
  }, [cart, eventId, memberId, loadedFor]); // eslint-disable-line react-hooks/exhaustive-deps

  // Lets the top bar show who is shopping and save their cart before logging out.
  useEffect(() => {
    setShopUser({ clientId, memberId: member?.id ?? null, name: member?.name ?? null, flush: flushPendingSave });
  }, [clientId, member?.id, member?.name]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => setShopUser(null), []);

  useEffect(() => {
    window.addEventListener("pagehide", flushPendingSave);
    return () => {
      window.removeEventListener("pagehide", flushPendingSave);
      flushPendingSave();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function selectMember(id: string) {
    if (id === memberId) return;
    flushPendingSave();
    currentMember.current = id;
    setMemberId(id);
    setLoadedFor(null);
    setCart({});
    setCartLoading(true);
    try {
      const saved = await loadCart({ data: { clientId, teamMemberId: id, pass: readShopPass(clientId) } });
      if (currentMember.current !== id) return;
      const restored = restoreCart(saved.items, items);
      setCart(restored);
      if (saved.eventId && events.some((e) => e.id === saved.eventId)) setEventId(saved.eventId);
      const n = cartCount(restored);
      if (n > 0) toast.success(`Welcome back — your cart still has ${n} ${n === 1 ? "item" : "items"}.`);
      setLoadedFor(id);
    } catch (e) {
      if (currentMember.current === id) toast.error(errorMessage(e));
    } finally {
      if (currentMember.current === id) setCartLoading(false);
    }
  }

  function setQty(id: string, q: number) {
    const item = byId.get(id);
    if (!item) return;
    setCart((c) => ({ ...c, [id]: clampQuantity(q, item.quantity) }));
  }

  const submit = useServerFn(submitShopOrder);
  const mutation = useMutation({
    mutationFn: submit,
    onSuccess: (res) => {
      if (!res.ok) {
        toast.error(res.error);
        // Stock may have changed since the page loaded: show the latest counts.
        queryClient.invalidateQueries({ queryKey: shopCatalogQuery(clientId).queryKey });
        return;
      }
      setPlaced({
        number: res.orderNumber,
        eventName: event?.name ?? "your event",
        memberName: member?.name ?? "",
        lines: lines.map((l) => ({ name: byId.get(l.itemId)?.name ?? "Item", quantity: l.quantity })),
      });
      setCart({});
      setWarehouseAddress({ ...emptyWarehouseAddress });
      setPaymentMemberId("");
      setNotes("");
      setLaborChoice("");
      setLaborComment("");
      setStep("browse");
      queryClient.invalidateQueries({ queryKey: ["shop"] });
      window.scrollTo({ top: 0 });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const missing: string[] = [];
  if (lines.length === 0) missing.push("at least one item");
  if (!memberId) missing.push("who's ordering");
  if (!eventId) missing.push("the event");
  if (codes.length > 0 && !codeId) missing.push("a billing code");
  if (!carrier) missing.push("a shipping account");
  if (!isWarehouseAddressComplete(warehouseAddress)) missing.push("the warehouse address");
  if (!paymentMemberId) missing.push("payment");
  if (!laborChoice) missing.push("additional labor");
  else if (!isAdditionalLaborComplete(laborChoice, laborComment)) missing.push("additional labor comments");

  function onSubmit() {
    if (missing.length > 0 || notOffered.length > 0 || overStock.length > 0 || !carrier || !paymentMemberId || !laborChoice) return;
    cancelPendingSave();
    mutation.mutate({
      data: {
        eventId,
        teamMemberId: memberId,
        billingCodeId: codeId || null,
        shippingCarrier: carrier,
        warehouseAddress,
        paymentMemberId,
        additionalLabor: laborChoice,
        laborComment,
        notes,
        items: lines,
        pass: readShopPass(clientId),
      },
    });
  }

  function goTo(next: Step) {
    if (next === "form") queryClient.invalidateQueries({ queryKey: shopCatalogQuery(clientId).queryKey });
    setOrderOpen(false);
    setStep(next);
    window.scrollTo({ top: 0 });
  }

  if (!catalog) return null;

  if (placed) {
    return (
      <div className="mx-auto max-w-2xl">
        <div className="flex items-start gap-3 rounded-xl border border-success/30 bg-success/10 p-6">
          <CheckCircle2 className="mt-0.5 size-7 shrink-0 text-success" aria-hidden="true" />
          <div className="min-w-0">
            <h1 className="font-display text-3xl text-foreground">Thank you for your order!</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              You will receive an email confirmation shortly with your order details. Our team will reach out if any additional information or clarification is needed.
            </p>
          </div>
        </div>
        <ul className="mt-6 divide-y divide-border rounded-xl border border-border bg-card shadow-soft">
          {placed.lines.map((l) => (
            <li key={l.name} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 px-5 py-3 text-sm">
              <span className="truncate">{l.name}</span>
              <span className="font-semibold tabular-nums">× {l.quantity}</span>
            </li>
          ))}
        </ul>
        <Button className="mt-6" onClick={() => setPlaced(null)}>
          Back to products
        </Button>
      </div>
    );
  }

  const summary = (mobile = false) => (
    <aside id={mobile ? "mobile-shop-order" : "shop-order"} className={cn("min-w-0", !mobile && "hidden lg:block lg:sticky lg:top-24 lg:self-start")} aria-labelledby={mobile ? "mobile-order-summary" : "order-summary"}>
      <div className="rounded-xl border border-border bg-card shadow-soft">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-5 py-4">
          <h2 id={mobile ? "mobile-order-summary" : "order-summary"} className="flex min-w-0 items-center gap-2 font-display text-xl text-foreground">
            <ClipboardList className="size-5 text-foreground" aria-hidden="true" /> Your order
          </h2>
          <span className="text-sm text-muted-foreground">
            {count} {count === 1 ? "item" : "items"}
          </span>
        </div>
        <div className="grid gap-4 p-5">
          {member && event ? (
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 rounded-lg bg-muted/60 p-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-semibold text-foreground">{member.name}</p>
                <p className="text-muted-foreground">{event.name}</p>
                <p className="text-xs text-muted-foreground">{fmtRange(event.start_date, event.end_date, event.date_label)}</p>
              </div>
              <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => goTo("start")}>
                Change
              </Button>
            </div>
          ) : null}
          {lines.length === 0 ? (
            <p className="text-sm text-muted-foreground">Add products to start your order.</p>
          ) : (
            <ul className="grid gap-2">
              {lines.map((l) => {
                const item = byId.get(l.itemId);
                if (!item) return null;
                const short = overStock.includes(l.itemId);
                const blocked = notOffered.includes(l.itemId) || short;
                return (
                  <li key={l.itemId} className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-2 text-sm">
                    <ItemImage src={item.image} alt="" compact className="size-10 shrink-0 rounded-md border border-border" />
                    <div className="min-w-0">
                      <p className={cn("truncate", blocked ? "text-destructive" : "text-foreground")}>{item.name}</p>
                      {short ? (
                        <p className="text-xs font-semibold text-destructive">
                          {item.quantity <= 0 ? "Out of stock — please remove" : `Only ${item.quantity} left — lower the quantity`}
                        </p>
                      ) : null}
                    </div>
                    <span className="font-semibold tabular-nums">× {l.quantity}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="rounded-full size-11 shrink-0 text-muted-foreground"
                      onClick={() => setQty(l.itemId, 0)}
                      aria-label={`Remove ${item.name}`}
                    >
                      <X className="size-4" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
          {step === "browse" ? (
            <Button size="lg" className="w-full shadow-lift" disabled={lines.length === 0} onClick={() => goTo("form")}>
              Continue to order form <ArrowRight />
            </Button>
          ) : (
            <>
              <Button
                size="lg"
                className="rounded-full w-full shadow-lift"
                disabled={missing.length > 0 || notOffered.length > 0 || overStock.length > 0 || mutation.isPending}
                onClick={onSubmit}
              >
                <PackageCheck /> {mutation.isPending ? "Submitting…" : "Submit order"}
              </Button>
              {missing.length > 0 ? (
                <p className="text-center text-xs text-muted-foreground">Still needed: {missing.join(", ")}.</p>
              ) : null}
              {overStock.length > 0 ? (
                <p role="alert" className="text-center text-xs text-destructive">
                  Some items sold out while you were shopping. Please update your order.
                </p>
              ) : null}
              <Button variant="ghost" size="sm" onClick={() => goTo("browse")}>
                <ArrowLeft /> Add more products
              </Button>
            </>
          )}
        </div>
      </div>
    </aside>
  );

  return (
    <div className={cn("min-w-0", step !== "start" && "pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-0")}>
      <header className="mb-6">
        <div className="min-w-0">
          {step !== "start" ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-ml-3 mb-2 text-muted-foreground hover:text-foreground"
              onClick={() => goTo(step === "form" ? "browse" : "start")}
            >
              <ArrowLeft /> {step === "form" ? "Back to products" : "Back to event & name"}
            </Button>
          ) : null}
          <h1 className="break-words text-2xl font-semibold text-foreground sm:text-3xl">
            {step === "browse" ? (event?.name ?? "Your event") : STEP_TITLE[step]}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">{STEP_INTRO[step]}</p>
        </div>
      </header>

      {step === "start" ? (
        <section aria-label="Who and which event" className="grid min-w-0 max-w-3xl grid-cols-[minmax(0,1fr)] gap-6">
          <FormCard n={1} title="Who is placing this order?">
              <div className="grid gap-1.5">
                <Label htmlFor="member">Team member</Label>
                <Select value={memberId} onValueChange={selectMember} disabled={!hydrated}>
                  <SelectTrigger id="member" className="h-11">
                    <SelectValue placeholder="Select your name">{member?.name}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {members.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                        {m.title ? <span className="text-muted-foreground"> · {m.title}</span> : null}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {members.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No team members are set up yet. Ask your events team to add you.</p>
                ) : null}
              </div>
            </FormCard>

            <FormCard n={2} title="Which event is it for?">
              <div className="grid gap-1.5">
                <Label htmlFor="event">Upcoming event</Label>
                <EventPicker id="event" events={events} value={eventId} onChange={setEventId} disabled={!hydrated} />
                {events.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No upcoming events yet. Your next shows will appear here once they are added.</p>
                ) : null}
              </div>
              {event ? (
                <div className="mt-5 grid gap-4 rounded-lg border border-border bg-background p-4 sm:grid-cols-2">
                  <InfoBlock label="When & where">
                    <p className="inline-flex items-center gap-1.5">
                      <CalendarDays className="size-4 text-muted-foreground" aria-hidden="true" /> {fmtRange(event.start_date, event.end_date, event.date_label)}
                    </p>
                    <p className="inline-flex items-center gap-1.5">
                      <MapPin className="size-4 text-muted-foreground" aria-hidden="true" />
                      {[event.venue, event.city].filter(Boolean).join(", ") || "Venue TBA"}
                      {event.booth ? ` · Booth ${event.booth}` : ""}
                    </p>
                  </InfoBlock>
                  <InfoBlock label="Ship to">
                    {eventDetail ? (
                      <p className="whitespace-pre-line">{eventDetail.event.shipping_address || "To be confirmed"}</p>
                    ) : (
                      <div className="grid gap-1.5 pt-0.5" aria-label="Loading address">
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-4 w-1/2" />
                      </div>
                    )}
                  </InfoBlock>
                  <InfoBlock label="Shipping deadline">
                    <p>{fmtDate(event.shipping_deadline)}</p>
                  </InfoBlock>
                  <InfoBlock label="Required Advanced Warehouse Delivery" labelClassName="text-[11px]">
                    <p>{fmtDate(event.delivery_date)}</p>
                  </InfoBlock>
                  {event.warehouse_delivery_date ? (
                    <InfoBlock label="Required Advanced Warehouse Delivery" labelClassName="text-[11px]">
                      <p>{fmtDate(event.warehouse_delivery_date)}</p>
                    </InfoBlock>
                  ) : null}
                  {eventDetail && eventDetail.documents.length > 0 ? (
                    <InfoBlock label="Exhibitor kit & documents">
                      <ul className="grid gap-1">
                        {eventDetail.documents.map((d) => (
                          <li key={d.id}>
                            {d.url ? (
                              <a href={d.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-medium text-link hover:underline">
                                <FileDown className="size-4 shrink-0" aria-hidden="true" /> {d.name}
                              </a>
                            ) : (
                              <span>{d.name}</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </InfoBlock>
                  ) : null}
                  <ShopDocumentUpload key={event.id} clientId={clientId} eventId={event.id} />
                </div>
              ) : null}
              {notOffered.length > 0 ? (
                <div className="mt-4 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">
                  <p className="font-semibold text-destructive">Not available for this event</p>
                  <ul className="mt-2 grid gap-1">
                    {notOffered.map((id) => (
                      <li key={id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                        <span className="truncate">{byId.get(id)?.name}</span>
                        <Button variant="outline" size="sm" onClick={() => setQty(id, 0)}>
                          Remove
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </FormCard>
          <div className="grid gap-2 sm:flex sm:items-center sm:justify-end">
            {!memberId || !eventId ? (
              <p className="text-sm text-muted-foreground sm:mr-auto">Pick your name and the event to see the products.</p>
            ) : null}
            {cartLoading ? <p className="text-sm text-muted-foreground sm:mr-auto">Checking for your saved cart…</p> : null}
            <Button size="lg" className="shadow-lift" disabled={!memberId || !eventId || cartLoading} onClick={() => goTo("browse")}>
              Choose products <ArrowRight />
            </Button>
          </div>
        </section>
      ) : (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        {step === "browse" ? (
          <section aria-labelledby="products" className="min-w-0">
            <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_260px] sm:items-end">
              <h2 id="products" className="font-display text-2xl text-foreground">
                Products <span className="text-base text-muted-foreground">({eventItems.length})</span>
              </h2>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <form method="get" role="search" onSubmit={(e) => e.preventDefault()}>
                  {category !== "All" ? <input type="hidden" name="cat" value={category} /> : null}
                  <Input
                    type="search"
                    name="q"
                    aria-label="Search products"
                    placeholder="Search products"
                    className="pl-9"
                    value={query}
                    onChange={(e) => {
                      const q = e.target.value;
                      setQuery(q);
                      navigate({ search: (prev) => ({ ...prev, q }), replace: true, resetScroll: false });
                    }}
                  />
                </form>
              </div>
            </div>
            <div className="mb-5 flex gap-2 overflow-x-auto pb-2 sm:flex-wrap" role="tablist" aria-label="Categories">
              {categories.map((c) => (
                <Link
                  key={c}
                  from={Route.fullPath}
                  search={(prev) => ({ ...prev, cat: c === "All" ? "" : c })}
                  replace
                  resetScroll={false}
                  role="tab"
                  aria-selected={category === c}
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full border px-3 text-sm font-medium transition-colors sm:h-8 sm:text-[13px]",
                    category === c
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  {c}
                </Link>
              ))}
            </div>
            {eventItems.length === 0 ? (
              <EmptyState title="No products yet">The product list is still being set up.</EmptyState>
            ) : visible.length === 0 ? (
              <EmptyState title="No products match your search" />
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {visible.map((item, index) => (
                  <ProductCard key={item.id} item={item} qty={cart[item.id] ?? 0} eager={index < 6} onChange={(q) => setQty(item.id, q)} />
                ))}
              </ul>
            )}
          </section>
        ) : (
          <section aria-label="Order form" className="grid gap-6">
            <FormCard n={1} title="Carrier">
              <div className="grid gap-5">
                {codes.length > 0 ? (
                  <div className="grid gap-1.5">
                    <Label htmlFor="billing-code">Billing code / bill-to account *</Label>
                    <Select value={codeId} onValueChange={setCodeId}>
                      <SelectTrigger id="billing-code" className="h-11">
                        <SelectValue placeholder="Select a billing code" />
                      </SelectTrigger>
                      <SelectContent>
                        {codes.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.code}
                            {c.description ? ` — ${c.description}` : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}
                <div className="grid gap-1.5">
                  <Label htmlFor="carrier">Carrier *</Label>
                  {carriers.length === 0 ? (
                    <p className="text-sm text-destructive">No FedEx or UPS account is on file. Ask your events team to add one.</p>
                  ) : (
                    <Select value={carrier} onValueChange={(v) => { if (v === "ups" || v === "fedex") setCarrier(v); }}>
                      <SelectTrigger id="carrier" className="h-11">
                        <SelectValue placeholder="Select a carrier" />
                      </SelectTrigger>
                      <SelectContent>
                        {carriers.map((c) => (
                          <SelectItem key={c.id} value={c.id}>{c.label} — ending {c.account_hint}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              </div>
            </FormCard>

            <FormCard n={2} title="Advanced Warehouse Address">
              <div className="grid gap-4 sm:grid-cols-2">
                {([
                  { key: "street", label: "Street address *", autoComplete: "address-line1", required: true, wide: true },
                  { key: "line2", label: "Apartment, suite, unit (optional)", autoComplete: "address-line2", required: false, wide: true },
                  { key: "city", label: "City *", autoComplete: "address-level2", required: true },
                  { key: "region", label: "State / province *", autoComplete: "address-level1", required: true },
                  { key: "postalCode", label: "ZIP / postal code *", autoComplete: "postal-code", required: true },
                  { key: "country", label: "Country *", autoComplete: "country-name", required: true },
                ] satisfies { key: keyof WarehouseAddress; label: string; autoComplete: string; required: boolean; wide?: boolean }[]).map((field) => (
                  <div key={field.key} className={cn("grid min-w-0 gap-1.5", "wide" in field && field.wide && "sm:col-span-2")}>
                    <Label htmlFor={`warehouse-${field.key}`}>{field.label}</Label>
                    <Input
                      id={`warehouse-${field.key}`}
                      name={`warehouse-${field.key}`}
                      autoComplete={`section-warehouse shipping ${field.autoComplete}`}
                      required={field.required}
                      className="h-11"
                      maxLength={200}
                      value={warehouseAddress[field.key]}
                      onChange={(e) => setWarehouseAddress((current) => ({ ...current, [field.key]: e.target.value }))}
                    />
                  </div>
                ))}
              </div>
            </FormCard>
            <FormCard n={3} title="Payment">
              <div className="grid min-w-0 gap-1.5">
                <Label htmlFor="payment-member">Team member / card *</Label>
                <Select value={paymentMemberId} onValueChange={setPaymentMemberId}>
                  <SelectTrigger id="payment-member" className="h-11">
                    <SelectValue placeholder="Select a team member’s card" />
                  </SelectTrigger>
                  <SelectContent>
                    {members.map((m) => (
                      <SelectItem key={m.id} value={m.id}>{paymentMemberLabel(m)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </FormCard>
            <div className="min-w-0 rounded-xl border border-border bg-card p-5 shadow-soft sm:p-6">
              <p className="mb-3 text-sm font-medium text-foreground">Additional labor *</p>
              <RadioGroup aria-label="Additional labor" aria-required="true" value={laborChoice} onValueChange={(value) => { if (value === "yes" || value === "no") setLaborChoice(value); }} className="gap-3">
                <div className="flex items-center gap-3">
                  <RadioGroupItem id="labor-yes" value="yes" aria-controls="labor-comment" aria-expanded={laborChoice === "yes"} />
                  <Label htmlFor="labor-yes">I need additional labor</Label>
                </div>
                <div className="flex items-center gap-3">
                  <RadioGroupItem id="labor-no" value="no" />
                  <Label htmlFor="labor-no">No additional labor needed</Label>
                </div>
              </RadioGroup>
              {laborChoice === "yes" ? (
                <div className="mt-4 grid gap-1.5">
                  <Label htmlFor="labor-comment">Additional labor comments *</Label>
                  <Textarea id="labor-comment" required rows={4} maxLength={500} value={laborComment} onChange={(e) => setLaborComment(e.target.value)} />
                </div>
              ) : null}
            </div>
            <FormCard n={4} title="Notes (optional)">
              <Textarea
                id="notes"
                aria-label="Notes & special instructions"
                rows={4}
                maxLength={2000}
                placeholder="Booth number, contact on site, anything we should know…"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </FormCard>
          </section>
        )}
        {summary()}
      </div>
      )}
      {step !== "start" ? (
        <>
        <Sheet open={orderOpen} onOpenChange={setOrderOpen}>
          <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto px-4 pt-12 pb-[calc(1rem+env(safe-area-inset-bottom))]" aria-describedby={undefined}>
            <SheetTitle className="sr-only">Your order</SheetTitle>
            {summary(true)}
          </SheetContent>
        </Sheet>
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-soft lg:hidden">
          <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
            <Button variant="outline" className="min-w-0 px-3" aria-haspopup="dialog" aria-expanded={orderOpen} onClick={() => setOrderOpen(true)}>
              <ClipboardList /> Your order <span aria-live="polite" className="tabular-nums">({count})</span>
            </Button>
            {step === "browse" ? (
            <Button className="min-w-0 px-3" disabled={lines.length === 0} onClick={() => goTo("form")}>
              Continue <ArrowRight />
            </Button>
            ) : (
              <Button className="min-w-0 px-3" onClick={() => setOrderOpen(true)}>
                Review order <ArrowRight />
              </Button>
            )}
          </div>
        </div>
        </>
      ) : null}
    </div>
  );
}

const STEP_TITLE: Record<Step, string> = { start: "Start your order", browse: "Products", form: "Order form" };
const STEP_INTRO: Record<Step, string> = {
  start: "Tell us who's ordering and which event it's for.",
  browse: "Pick what you need for your show, then continue to the order form.",
  form: "Tell us how to bill and ship it.",
};

function ProductCard({ item, qty, eager, onChange }: { item: ShopItem; qty: number; eager: boolean; onChange: (q: number) => void }) {
  const out = item.quantity <= 0;
  return (
    <li
      className={cn(
        "flex flex-col overflow-hidden rounded-xl border bg-card shadow-soft transition-shadow",
        qty > 0 ? "border-primary ring-1 ring-primary" : "border-border",
      )}
    >
      <ItemImage src={item.image} alt={item.name} eager={eager} soldOut={out} className="aspect-[4/3] border-b border-border" />
      <div className="flex flex-1 flex-col p-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{item.subcategory ?? item.category}</p>
        <p className="mt-0.5 font-semibold leading-snug text-foreground">{item.name}</p>
        {item.description ? <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">{item.description}</p> : null}
        <div className="mt-auto grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 pt-4">
          <span className={cn("min-w-0 text-sm", out ? "font-semibold text-destructive" : "text-muted-foreground")}>
            {out ? "Out of stock" : `${item.quantity} available`}
          </span>
          {out ? null : qty === 0 ? (
            <Button size="sm" variant="outline" onClick={() => onChange(1)} aria-label={`Add ${item.name}`}>
              <Plus /> Add
            </Button>
          ) : (
            <QtyStepper name={item.name} value={qty} max={item.quantity} onChange={onChange} />
          )}
        </div>
      </div>
    </li>
  );
}

function ShopSkeleton() {
  return (
    <div className="min-w-0" aria-busy="true" aria-label="Loading the shop">
      <div className="mb-8 grid gap-3">
        <Skeleton className="h-9 w-2/3 max-w-md sm:h-12" />
        <Skeleton className="h-4 w-full max-w-sm" />
      </div>
      <div className="grid max-w-3xl gap-6">
        {[0, 1].map((n) => (
          <div key={n} className="rounded-xl border border-border bg-card p-4 shadow-soft sm:p-6">
            <div className="mb-5 flex items-center gap-3">
              <Skeleton className="size-7 shrink-0 rounded-full" />
              <Skeleton className="h-6 w-56 max-w-[70%]" />
            </div>
            <Skeleton className="mb-2 h-4 w-28" />
            <Skeleton className="h-11 w-full" />
          </div>
        ))}
        <Skeleton className="h-11 w-44 justify-self-end rounded-md" />
      </div>
    </div>
  );
}

function FormCard({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-card p-4 shadow-soft sm:p-6">
      <div className="mb-4 flex items-center gap-3">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{n}</span>
        <h2 className="min-w-0 font-display text-xl text-foreground">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function InfoBlock({ label, labelClassName, children }: { label: string; labelClassName?: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 gap-1 text-sm">
      <p className={cn("text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground", labelClassName)}>{label}</p>
      {children}
    </div>
  );
}

function QtyStepper({ name, value, max, onChange }: { name: string; value: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="grid shrink-0 grid-cols-[44px_44px_44px] items-center overflow-hidden rounded-md border border-input">
      <Button type="button" variant="ghost" size="icon" className="size-11 rounded-none" onClick={() => onChange(value - 1)} aria-label={`Fewer ${name}`}>
        <Minus className="size-3.5" />
      </Button>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={max}
        value={value}
        aria-label={`Quantity of ${name}`}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-11 w-11 min-w-0 border-x border-input bg-transparent text-center text-base tabular-nums outline-hidden focus-visible:ring-1 focus-visible:ring-ring [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-11 rounded-none"
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        aria-label={`More ${name}`}
      >
        <Plus className="size-3.5" />
      </Button>
    </div>
  );
}
