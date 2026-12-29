import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { orderAiSummarySchema, orderSummarySourceKey, type OrderAiResult } from "./order-ai";

export const getOrderAiSummary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ orderId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<OrderAiResult> => {
    const { data: admin, error: roleError } = await context.supabase.rpc("is_admin");
    if (roleError || !admin) throw new Error("Only admins can read order summaries.");
    // The caller's RLS is authoritative before any privileged summary write or AI call.
    const { data: order, error } = await context.supabase.from("orders")
      .select("notes, order_items(item_name, quantity)").eq("id", data.orderId).maybeSingle();
    if (error || !order) throw new Error("Order not found.");
    const bytes = new TextEncoder().encode(`v1:${orderSummarySourceKey(order)}`);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    const sourceHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const read = async (): Promise<OrderAiResult> => {
      const { data: cached, error: readError } = await supabaseAdmin.from("order_ai_summaries")
        .select("status, summary, error").eq("order_id", data.orderId).eq("source_hash", sourceHash).maybeSingle();
      if (readError || !cached) throw new Error("The order summary could not be loaded.");
      if (cached.status === "complete" && cached.summary) return { status: "complete", summary: orderAiSummarySchema.parse(JSON.parse(cached.summary)) };
      if (cached.status === "failed") return { status: "failed", summary: null, error: cached.error ?? "The AI summary is unavailable." };
      return { status: "pending", summary: null };
    };
    // Unique order/source key prevents reloads or simultaneous admins from paying for duplicates.
    const { error: claimError } = await supabaseAdmin.from("order_ai_summaries").insert({ order_id: data.orderId, source_hash: sourceHash });
    if (claimError?.code === "23505") return read();
    if (claimError) throw new Error("The order summary could not be started.");
    const { generateOrderAiSummary, orderAiError } = await import("./order-ai.server");
    try {
      const summary = await generateOrderAiSummary(order);
      const { error: saveError } = await supabaseAdmin.from("order_ai_summaries")
        .update({ status: "complete", summary: JSON.stringify(summary) }).eq("order_id", data.orderId).eq("source_hash", sourceHash);
      if (saveError) throw new Error("The AI summary could not be saved.");
      return { status: "complete", summary };
    } catch (error) {
      const message = orderAiError(error);
      await supabaseAdmin.from("order_ai_summaries").update({ status: "failed", error: message })
        .eq("order_id", data.orderId).eq("source_hash", sourceHash);
      return { status: "failed", summary: null, error: message };
    }
  });
