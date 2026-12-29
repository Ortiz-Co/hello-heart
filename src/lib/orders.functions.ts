import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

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

export const submitOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => orderInput.parse(d))
  .handler(async ({ data, context }) => {
    const { data: orderId, error } = await context.supabase.rpc("admin_place_order", {
      p_event_id: data.eventId,
      p_team_member_id: data.teamMemberId,
      p_billing_code_id: data.billingCodeId as string,
      p_shipping_carrier: data.shippingCarrier,
      p_notes: data.notes,
      p_items: data.items.map((i) => ({ item_id: i.itemId, quantity: i.quantity })),
    });
    if (error || !orderId) {
      return { ok: false as const, error: error?.message ?? "The order could not be placed." };
    }
    const { sendOrderConfirmation } = await import("@/lib/order-email.server");
    const { sent } = await sendOrderConfirmation(orderId);
    return { ok: true as const, orderId, emailSent: sent };
  });

export const sendOrderSummary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ orderId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: admin, error } = await context.supabase.rpc("is_admin");
    if (error || !admin) throw new Error("Only staff admins can send order summaries.");
    // Read as the signed-in admin so an order from another admin area is not found.
    const { data: own } = await context.supabase.from("orders").select("id").eq("id", data.orderId).maybeSingle();
    if (!own) throw new Error("Order not found.");
    const { sendOrderConfirmation } = await import("@/lib/order-email.server");
    return sendOrderConfirmation(data.orderId, true);
  });
