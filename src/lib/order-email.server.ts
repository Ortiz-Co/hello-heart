import { eventsEmailRecipients, orderEmailRecipients, type OrderEmailData } from "@/lib/order-email";

import { sendTemplateEmail } from "@/lib/email-templates/send-email";

/**
 * Emails the order confirmation to the team member, the client's confirmation address
 * and the Ortiz&Co. Events copy. Never throws: the order is already placed.
 */
export async function sendOrderConfirmation(orderId: string, summaryOnly = false): Promise<{ sent: boolean; error?: string }> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: order, error } = await supabaseAdmin
        .from("orders")
        .select(
          "order_number, created_at, status, tracking_number, team_member_name, team_member_email, shipping_carrier, shipping_account, billing_code, notes, clients(name, confirmation_email, admin_groups(events_email)), events(name, start_date, end_date, date_label, venue, city, booth, shipping_address, shipping_deadline), order_items(item_name, category, quantity)",
        )
        .eq("id", orderId)
        .maybeSingle();
    const settings = order?.clients?.admin_groups;
    if (error || !order || !order.events || !order.clients) {
      console.error("order email: could not load order", orderId, error?.message);
      return { sent: false, error: "The order could not be loaded for email." };
    }
    const to = orderEmailRecipients(
      summaryOnly,
      order.team_member_email,
      order.clients.confirmation_email,
      settings?.events_email,
    );
    if (to.length === 0) return { sent: false, error: "Add a valid team member email using Edit order before sending." };

    const emailOrder: OrderEmailData = {
      orderNumber: order.order_number,
      createdAt: order.created_at,
      clientName: order.clients.name,
      teamMemberName: order.team_member_name,
      event: {
        name: order.events.name,
        startDate: order.events.start_date,
        endDate: order.events.end_date,
        dateLabel: order.events.date_label,
        venue: order.events.venue,
        city: order.events.city,
        booth: order.events.booth,
        shippingAddress: order.events.shipping_address,
        shippingDeadline: order.events.shipping_deadline,
      },
      items: order.order_items.map((i) => ({ name: i.item_name, category: i.category, quantity: i.quantity })),
      shippingCarrier: order.shipping_carrier,
      shippingAccount: order.shipping_account,
      billingCode: order.billing_code,
      notes: order.notes,
      status: order.status,
      trackingNumber: order.tracking_number,
    };

    const replyTo = eventsEmailRecipients(settings?.events_email)[0];
    const template = summaryOnly ? "order-summary" : "order-confirmation";
    // A manual click is a new send; confirmation retries share their order identity.
    const sendId = summaryOnly ? crypto.randomUUID() : orderId;
    let allSent = true;
    for (const [index, recipient] of to.entries()) {
      try {
        const result = await sendTemplateEmail(template, recipient, {
          templateData: { order: emailOrder },
          idempotencyKey: `${template}-${sendId}-${index}`,
          ...(replyTo ? { replyTo } : {}),
          essential: true,
        });
        if (!result.sent) allSent = false;
      } catch (error) {
        allSent = false;
        console.error("order email: send failed", error instanceof Error ? error.message : error);
      }
    }
    if (!allSent) return { sent: false, error: "One or more emails could not be sent. Check email sending status in More → Emails." };
    return { sent: true };
  } catch (e) {
    console.error("order email: unexpected error", e instanceof Error ? e.message : e);
    return { sent: false, error: "The summary could not be sent. Please try again." };
  }
}
