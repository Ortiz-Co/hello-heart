import { useAdminCompany } from "@/hooks/use-admin-company";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { PageHeader, EmptyState } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { adminEventsQuery, adminOrdersQuery } from "@/lib/admin-queries";
import { fmtDate, fmtRange, isUpcoming } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/")({
  head: () => ({
    meta: [
      { title: "Admin overview \u2014 Admin" },
      { name: "description", content: "Review orders, inventory activity and upcoming events." },
      { property: "og:title", content: "Admin overview \u2014 Admin" },
      { property: "og:description", content: "Review orders, inventory activity and upcoming events." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(adminOrdersQuery({})),
      context.queryClient.ensureQueryData(adminEventsQuery()),
    ]);
  },
  component: Overview,
});

function Stat({ label, value, hint }: { label: string; value: number | string; hint?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-soft">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <p className="mt-2 font-display text-4xl text-foreground">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function Overview() {
  const company = useAdminCompany();
  const { data: orders } = useSuspenseQuery(adminOrdersQuery(company ? { client: company.id } : {}));
  const { access } = Route.useRouteContext();
  const { data: events } = useSuspenseQuery(adminEventsQuery(company?.id));
  const upcoming = events.filter(isUpcoming);
  const open = orders.filter((o) => o.status === "submitted" || o.status === "processing");
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const thisMonth = orders.filter((o) => new Date(o.created_at) >= monthStart);

  return (
    <div>
      <PageHeader eyebrow={`${company?.name ?? access.group_name ?? ""} admin`.trim()} title="Overview" />
      <div className="mb-10 grid gap-4 sm:grid-cols-3">
        <Stat label="Open orders" value={open.length} hint="Submitted or processing" />
        <Stat label="Orders this month" value={thisMonth.length} />
        <Stat label="Upcoming events" value={upcoming.length} />
      </div>

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-2xl">Latest orders</h2>
            <Link to="/admin/orders" className="text-sm font-semibold text-link hover:underline">
              All orders
            </Link>
          </div>
          {orders.length === 0 ? (
            <EmptyState title="No orders yet" />
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-soft">
              {orders.slice(0, 8).map((o) => (
                <li key={o.id}>
                  <Link
                    to="/admin/orders/$orderId"
                    params={{ orderId: o.id }}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-5 py-3 hover:bg-muted/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">
                        <span className="font-mono text-muted-foreground">#{o.order_number}</span> {o.event?.name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {o.client?.name} · {o.team_member_name} · {fmtDate(o.created_at)}
                      </p>
                    </div>
                    <StatusBadge status={o.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-2xl">Coming up</h2>
            <Link to="/admin/events" className="text-sm font-semibold text-link hover:underline">
              All events
            </Link>
          </div>
          {upcoming.length === 0 ? (
            <EmptyState title="No upcoming events" />
          ) : (
            <ul className="grid gap-3">
              {upcoming.slice(0, 6).map((e) => (
                <li key={e.id}>
                  <Link
                    to="/admin/events/$eventId"
                    params={{ eventId: e.id }}
                    className="block rounded-xl border border-border bg-card p-4 shadow-soft hover:border-primary/50"
                  >
                    <p className="font-semibold text-foreground">{e.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {e.client?.name} · {fmtRange(e.start_date, e.end_date, e.date_label)} · {e.city ?? "City TBA"}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {e.orders[0]?.count ?? 0} orders
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
