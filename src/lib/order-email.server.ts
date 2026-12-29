import { eventsEmailRecipients, orderEmailRecipients, type OrderEmailData } from "@/lib/order-email";

import { row } from "@/lib/db.server";
import type { OrderLine } from "@/lib/types";
import { sendTemplateEmail } from "@/lib/email-templates/send-email";

/**
 * Emails the order confirmation to the team member, the client's confirmation address
 * and the Ortiz&Co. Events copy. Never throws: the order is already placed.
 */
export async function sendOrderConfirmation(orderId: string, summaryOnly = false): Promise<{ sent: boolean; error?: string }> {
  try {
    const order = await row(
      `select o.*, json_build_object('name', c.name, 'confirmation_email', c.confirmation_email) as client,
         to_json(e) as event, (select events_email from site_settings) as events_email,
         (select coalesce(json_agg(l), '[]') from order_items l where l.order_id = o.id) as order_items
       from orders o join clients c on c.id = o.client_id join events e on e.id = o.event_id where o.id = $1`,
      [orderId],
    );
    if (!order) return { sent: false, error: "The order could not be loaded for email." };
    const to = orderEmailRecipients(
      summaryOnly,
      order.team_member_email,
      order.client.confirmation_email,
      order.events_email,
    );
    if (to.length === 0) return { sent: false, error: "Add a valid team member email using Edit order before sending." };

    const emailOrder: OrderEmailData = {
      orderNumber: order.order_number,
      createdAt: order.created_at,
      clientName: order.client.name,
      teamMemberName: order.team_member_name,
      event: {
        name: order.event.name,
        startDate: order.event.start_date,
        endDate: order.event.end_date,
        dateLabel: order.event.date_label,
        venue: order.event.venue,
        city: order.event.city,
        booth: order.event.booth,
        shippingAddress: order.event.shipping_address,
        shippingDeadline: order.event.shipping_deadline,
      },
      items: order.order_items.map((i: OrderLine) => ({ name: i.item_name, category: i.category, quantity: i.quantity })),
      shippingCarrier: order.shipping_carrier,
      shippingAccount: order.shipping_account,
      billingCode: order.billing_code,
      notes: order.notes,
      status: order.status,
      trackingNumber: order.tracking_number,
    };

    const replyTo = eventsEmailRecipients(order.events_email)[0];
    const template = summaryOnly ? "order-summary" : "order-confirmation";
    // A manual click is a new send; confirmation retries share their order identity.
    const sendId = summaryOnly ? crypto.randomUUID() : orderId;
    let allSent = true;
    for (const [index, recipient] of to.entries()) {
      try {
        await sendTemplateEmail(template, recipient, {
          templateData: { order: emailOrder },
          idempotencyKey: `${template}-${sendId}-${index}`,
          ...(replyTo ? { replyTo } : {}),
        });
      } catch (error) {
        allSent = false;
        console.error("order email: send failed", error instanceof Error ? error.message : error);
      }
    }
    if (!allSent) return { sent: false, error: "One or more emails could not be sent. The order is saved." };
    return { sent: true };
  } catch (e) {
    console.error("order email: unexpected error", e instanceof Error ? e.message : e);
    return { sent: false, error: "The summary could not be sent. Please try again." };
  }
}
