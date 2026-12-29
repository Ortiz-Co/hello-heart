import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireMember } from "@/lib/auth-middleware";
import { isRuleMessage, row } from "@/lib/db.server";
import { sendOrderConfirmation } from "@/lib/order-email.server";

const orderInput = z.object({
  eventId: z.string().uuid(),
  teamMemberId: z.string().uuid(),
  billingCodeId: z.string().uuid().nullable(),
  shippingCarrier: z.enum(["fedex", "ups"]),
  notes: z.string().max(4000),
  items: z
    .array(z.object({ itemId: z.string().uuid(), quantity: z.number().int().min(1).max(100000) }))
    .min(1)
    .max(500),
});

/** Staff enter an order for a customer. It is recorded under the signed-in person's name. */
export const submitOrder = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) => orderInput.parse(d))
  .handler(async ({ data, context }) => {
    const { member } = context;
    const event = await row("select client_id from events where id = $1", [data.eventId]);
    if (!event || !member.clientIds.includes(event.client_id)) {
      return { ok: false as const, error: "This event is not available." };
    }
    let orderId: string;
    try {
      orderId = (await row("select create_order_checked($1, $2, $3, $4, $5, $6, $7, $8) as id", [
        data.eventId,
        data.teamMemberId,
        data.billingCodeId,
        data.shippingCarrier,
        data.notes,
        JSON.stringify(data.items.map((i) => ({ item_id: i.itemId, quantity: i.quantity }))),
        member.id,
        member.email,
      ]))!.id;
    } catch (error) {
      if (isRuleMessage(error)) return { ok: false as const, error: error.message };
      throw error;
    }
    const { sent } = await sendOrderConfirmation(orderId);
    return { ok: true as const, orderId, emailSent: sent };
  });

export const sendOrderSummary = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) => z.object({ orderId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const own = await row("select id from orders where id = $1 and client_id = any ($2)", [
      data.orderId, context.member.clientIds,
    ]);
    if (!own) throw new Error("Order not found.");
    return sendOrderConfirmation(data.orderId, true);
  });
