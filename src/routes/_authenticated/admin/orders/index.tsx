import { useAdminCompany } from "@/hooks/use-admin-company";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { ClipboardPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, PageHeader } from "@/components/app/page-header";
import { ORDER_STATUSES, StatusBadge } from "@/components/app/status-badge";
import { adminClientsQuery, adminEventsQuery, adminOrdersQuery } from "@/lib/admin-queries";
import { fmtDateTime } from "@/lib/format";

type Search = { client?: string; event?: string; status?: string };

export const Route = createFileRoute("/_authenticated/admin/orders/")({
  validateSearch: (s: Record<string, unknown>): Search => {
    const out: Search = {};
    for (const k of ["client", "event", "status"] as const) {
      const v = s[k];
      if (typeof v === "string" && v) out[k] = v;
    }
    return out;
  },
  head: () => ({
    meta: [
      { title: "Orders \u2014 Admin" },
      { name: "description", content: "Review and manage event orders in the ordering portal." },
      { property: "og:title", content: "Orders \u2014 Admin" },
      { property: "og:description", content: "Review and manage event orders in the ordering portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(adminClientsQuery()),
      context.queryClient.ensureQueryData(adminEventsQuery()),
    ]);
  },
  component: AdminOrders,
});

const ALL = "__all";

function AdminOrders() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/admin/orders/" });
  const company = useAdminCompany();
  const { data: events } = useSuspenseQuery(adminEventsQuery());
  const { data: orders = [], isLoading } = useQuery(adminOrdersQuery({ ...search, ...(company ? { client: company.id } : {}) }));
  const eventOptions = events.filter((e) => e.client_id === company?.id);

  function setFilter(key: keyof Search, value: string) {
    navigate({
      search: (prev: Search) => {
        const next: Search = { ...prev };
        if (value === ALL) delete next[key];
        else next[key] = value;
        if (key === "client") delete next.event;
        return next;
      },
    });
  }

  const totalItems = orders.reduce((s, o) => s + o.order_items.reduce((a, i) => a + i.quantity, 0), 0);

  return (
    <div>
      <PageHeader
        title="Orders"
        description="Orders for the selected company, with who each order is for."
        actions={
          <Button asChild>
            <Link to="/admin/new-order" search={search.client ? { client: search.client } : {}}>
              <ClipboardPlus /> New order
            </Link>
          </Button>
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Select value={search.event ?? ALL} onValueChange={(v) => setFilter("event", v)}>
          <SelectTrigger className="w-64" aria-label="Filter by event">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All events</SelectItem>
            {eventOptions.map((e) => (
              <SelectItem key={e.id} value={e.id}>
                {e.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={search.status ?? ALL} onValueChange={(v) => setFilter("status", v)}>
          <SelectTrigger className="w-40" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            {ORDER_STATUSES.map((s) => (
              <SelectItem key={s} value={s} className="capitalize">
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {search.event || search.status ? (
          <Button variant="ghost" size="sm" onClick={() => navigate({ search: company ? { client: company.id } : {} })}>
            Clear filters
          </Button>
        ) : null}
        <span className="ml-auto text-sm text-muted-foreground">
          {orders.length} orders · {totalItems} items
        </span>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : orders.length === 0 ? (
        <EmptyState title="No orders match" />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-soft">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-5 py-3 font-semibold">Order</th>
                <th className="px-5 py-3 font-semibold">Client</th>
                <th className="px-5 py-3 font-semibold">Event</th>
                <th className="px-5 py-3 font-semibold">Ordered by</th>
                <th className="px-5 py-3 font-semibold">Submitted</th>
                <th className="px-5 py-3 text-right font-semibold">Items</th>
                <th className="px-5 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-t border-border hover:bg-muted/30">
                  <td className="px-5 py-3">
                    <Link to="/admin/orders/$orderId" params={{ orderId: o.id }} className="font-mono font-semibold text-link hover:underline">
                      #{o.order_number}
                    </Link>
                  </td>
                  <td className="px-5 py-3">{o.client?.name}</td>
                  <td className="px-5 py-3">{o.event?.name}</td>
                  <td className="px-5 py-3">
                    {o.team_member_name}
                    {o.submitted_by_email ? <p className="text-xs text-muted-foreground">{o.submitted_by_email}</p> : null}
                  </td>
                  <td className="px-5 py-3 text-muted-foreground">{fmtDateTime(o.created_at)}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{o.order_items.reduce((s, i) => s + i.quantity, 0)}</td>
                  <td className="px-5 py-3">
                    <StatusBadge status={o.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
