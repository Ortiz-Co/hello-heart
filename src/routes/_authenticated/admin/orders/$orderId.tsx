import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, PageHeader } from "@/components/app/page-header";
import { OrderDetail } from "@/components/app/order-detail";
import { OrderEditDialog } from "@/components/app/order-edit-dialog";
import { OrderTracking } from "@/components/app/order-tracking";
import { OrderAiSummary } from "@/components/app/order-ai-summary";
import { OrderSummaryEmail } from "@/components/app/order-summary-email";
import { ORDER_STATUSES, type OrderStatus } from "@/components/app/status-badge";
import { adminOrderQuery, useAdminMutation } from "@/lib/admin-queries";

export const Route = createFileRoute("/_authenticated/admin/orders/$orderId")({
  validateSearch: (s: Record<string, unknown>): { placed?: boolean } =>
    s["placed"] === true || s["placed"] === "true" ? { placed: true } : {},
  head: () => ({
    meta: [
      { title: "Order \u2014 Admin" },
      { name: "description", content: "Review an event order and its fulfillment status in the ordering portal." },
      { property: "og:title", content: "Order \u2014 Admin" },
      { property: "og:description", content: "Review an event order and its fulfillment status in the ordering portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context, params }) => {
    const o = await context.queryClient.ensureQueryData(adminOrderQuery(params.orderId));
    if (!o) throw notFound();
  },
  errorComponent: () => <EmptyState title="This order didn't load" />,
  notFoundComponent: () => <EmptyState title="Order not found" />,
  component: AdminOrder,
});

function AdminOrder() {
  const { orderId } = Route.useParams();
  const { placed } = Route.useSearch();
  const { data: order } = useSuspenseQuery(adminOrderQuery(orderId));
  const setStatus = useAdminMutation(
    (status: OrderStatus) => supabase.from("orders").update({ status }).eq("id", orderId),
    { success: "Status updated", extraKeys: [["order", orderId], ["orders"]] },
  );
  if (!order) return null;
  return (
    <div>
      <Link to="/admin/orders" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" /> Orders
      </Link>
      {placed ? (
        <div className="mb-8 flex items-start gap-3 rounded-xl border border-success/30 bg-success/10 p-5">
          <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-success" aria-hidden="true" />
          <div>
            <p className="font-display text-xl text-foreground">Order #{order.order_number} placed</p>
            <p className="text-sm text-muted-foreground">
              Saved for {order.team_member_name}
              {order.client?.name ? ` at ${order.client.name}` : ""}.
            </p>
          </div>
        </div>
      ) : null}
      <PageHeader
        eyebrow={order.client?.name}
        title={`Order #${order.order_number}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <OrderSummaryEmail orderId={order.id} />
            <OrderEditDialog order={order} />
            <div className="grid gap-1.5">
            <Select value={order.status} onValueChange={(v) => setStatus.mutate(v as OrderStatus)}>
              <SelectTrigger id="order-status" aria-label="Status" className="h-10 w-44 bg-background capitalize shadow-none md:h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ORDER_STATUSES.map((s) => (
                  <SelectItem key={s} value={s} className="capitalize">
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            </div>
          </div>
        }
      />
      <OrderAiSummary orderId={order.id} source={order} />
      <OrderDetail order={order} trackingEditor={<OrderTracking orderId={order.id} tracking={order.tracking_number} revision={order.edit_revision} />} />
    </div>
  );
}
