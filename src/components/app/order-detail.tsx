import { CalendarDays, MapPin } from "lucide-react";
import type { ReactNode } from "react";
import { StatusBadge, type OrderStatus } from "@/components/app/status-badge";
import { fmtDateTime, fmtRange } from "@/lib/format";
import { orderPaymentReference } from "@/lib/shop-payment";

type OrderDetailData = {
  order_number: number;
  status: OrderStatus;
  created_at: string;
  team_member_name: string;
  team_member_email: string | null;
  submitted_by_email: string | null;
  billing_code: string | null;
  shipping_carrier: string;
  shipping_account: string;
  notes: string | null;
  tracking_number?: string | null;
  event: {
    name: string;
    start_date: string | null;
    date_label?: string | null;
    end_date: string | null;
    city: string | null;
    venue: string | null;
    shipping_address: string | null;
  } | null;
  order_items: { id: string; item_name: string; category: string | null; quantity: number }[];
};

export function OrderDetail({ order, trackingEditor }: { order: OrderDetailData; trackingEditor?: ReactNode }) {
  const total = order.order_items.reduce((s, i) => s + i.quantity, 0);
  const payment = orderPaymentReference(order.notes);
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <section className="rounded-xl border border-border bg-card shadow-soft">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 className="font-display text-xl">Items ordered</h2>
          <span className="text-sm text-muted-foreground">{total} total</span>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
              <th className="px-6 py-2 font-semibold">Item</th>
              <th className="px-6 py-2 font-semibold">Category</th>
              <th className="px-6 py-2 text-right font-semibold">Qty</th>
            </tr>
          </thead>
          <tbody>
            {order.order_items.map((i) => (
              <tr key={i.id} className="border-t border-border">
                <td className="px-6 py-3 font-medium text-foreground">{i.item_name}</td>
                <td className="px-6 py-3 text-muted-foreground">{i.category ?? "—"}</td>
                <td className="px-6 py-3 text-right font-semibold tabular-nums">{i.quantity}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {order.notes ? (
          <div className="border-t border-border px-6 py-4 text-sm">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Notes</p>
            <p className="whitespace-pre-line">{order.notes}</p>
          </div>
        ) : null}
      </section>

      <section className="grid gap-4 self-start rounded-xl border border-border bg-card p-6 text-sm shadow-soft">
        <div className="flex items-center justify-between">
          <span className="font-mono text-muted-foreground">Order #{order.order_number}</span>
          <StatusBadge status={order.status} />
        </div>
        {order.event ? (
          <div>
            <p className="font-display text-xl text-foreground">{order.event.name}</p>
            <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
              <CalendarDays className="size-4" aria-hidden="true" /> {fmtRange(order.event.start_date, order.event.end_date, order.event.date_label)}
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-muted-foreground">
              <MapPin className="size-4" aria-hidden="true" />
              {[order.event.venue, order.event.city].filter(Boolean).join(", ") || "Venue TBA"}
            </p>
          </div>
        ) : null}
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 border-t border-border pt-4">
          <dt className="text-muted-foreground">Team member</dt>
          <dd className="font-medium">{order.team_member_name}</dd>
          <dt className="text-muted-foreground">Submitted</dt>
          <dd>{fmtDateTime(order.created_at)}</dd>
          {order.submitted_by_email ? (
            <>
              <dt className="text-muted-foreground">Entered by</dt>
              <dd className="truncate">{order.submitted_by_email}</dd>
            </>
          ) : null}
          <dt className="text-muted-foreground">Billing code</dt>
          <dd>{order.billing_code ?? "—"}</dd>
          <dt className="text-muted-foreground">Payment</dt>
          <dd className="min-w-0 break-words">{payment ?? "Not specified"}</dd>
          <dt className="text-muted-foreground">Shipping</dt>
          <dd>
            {order.shipping_carrier === "ups" ? "UPS" : "FedEx"} <span className="font-mono">#{order.shipping_account}</span>
          </dd>
          <dt className="text-muted-foreground">Tracking #</dt>
          <dd className="min-w-0 break-all">{trackingEditor ?? order.tracking_number ?? "Not added"}</dd>
          {order.event?.shipping_address ? (
            <>
              <dt className="text-muted-foreground">Ship to</dt>
              <dd className="whitespace-pre-line">{order.event.shipping_address}</dd>
            </>
          ) : null}
        </dl>
      </section>
    </div>
  );
}
