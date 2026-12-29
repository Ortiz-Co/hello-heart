import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireMember } from "@/lib/auth-middleware";
import { row, rows } from "@/lib/db.server";
import { orderAiSummarySchema, orderSummarySourceKey, type OrderAiResult, type OrderSummarySource } from "./order-ai";
import { aiIsOn, generateOrderAiSummary, orderAiError } from "./order-ai.server";

export const getOrderAiSummary = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((input: unknown) => z.object({ orderId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<OrderAiResult> => {
    const order = await row<OrderSummarySource>(
      `select o.notes, (select coalesce(json_agg(json_build_object('item_name', l.item_name, 'quantity', l.quantity)), '[]')
                          from order_items l where l.order_id = o.id) as order_items
         from orders o where o.id = $1 and o.client_id = any ($2)`,
      [data.orderId, context.member.clientIds],
    );
    if (!order) throw new Error("Order not found.");
    const bytes = new TextEncoder().encode(`v1:${orderSummarySourceKey(order)}`);
    const sourceHash = Buffer.from(await crypto.subtle.digest("SHA-256", bytes)).toString("hex");
    const key = [data.orderId, sourceHash];
    const saved = await row(
      "select status, summary, error from order_ai_summaries where order_id = $1 and source_hash = $2",
      key,
    );
    if (saved?.status === "complete" && saved.summary)
      return { status: "complete", summary: orderAiSummarySchema.parse(JSON.parse(saved.summary)) };
    if (!aiIsOn()) return { status: "off", summary: null };
    if (saved?.status === "failed")
      return { status: "failed", summary: null, error: saved.error ?? "The AI summary is unavailable." };
    // The order and its contents are the key, so reloads or two people at once never pay twice.
    const claimed = await row(
      "insert into order_ai_summaries (order_id, source_hash) values ($1, $2) on conflict do nothing returning order_id",
      key,
    );
    if (!claimed) return { status: "pending", summary: null };
    const finish = (status: string, summary: string | null, error: string | null) =>
      rows("update order_ai_summaries set status = $3, summary = $4, error = $5 where order_id = $1 and source_hash = $2", [
        ...key, status, summary, error,
      ]);
    try {
      const summary = await generateOrderAiSummary(order);
      await finish("complete", JSON.stringify(summary), null);
      return { status: "complete", summary };
    } catch (error) {
      const message = orderAiError(error);
      await finish("failed", null, message);
      return { status: "failed", summary: null, error: message };
    }
  });
