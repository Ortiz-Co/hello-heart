import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import { ORDER_SUMMARY_INSTRUCTIONS, orderAiSummarySchema, orderSummaryInput, type OrderSummarySource } from "./order-ai";

export async function generateOrderAiSummary(source: OrderSummarySource) {
  const stream = await streamResponse({
    model: "openai/gpt-6-astra",
    input: [
      { role: "system", content: ORDER_SUMMARY_INSTRUCTIONS },
      { role: "user", content: JSON.stringify(orderSummaryInput(source)) },
    ],
    text: { format: {
      type: "json_schema", name: "order_summary", strict: true,
      schema: { type: "object", additionalProperties: false, required: ["items", "labor", "comments"], properties: {
        items: { type: "string" }, labor: { type: "string" }, comments: { type: "string" },
      } },
    } },
  });
  let text = "";
  let completed = false;
  let refused = false;
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") text += event.delta;
    if (event.type === "response.refusal.delta" || event.type === "response.refusal.done") refused = true;
    if (event.type === "response.completed") completed = true;
    if (event.type === "response.incomplete") throw new Error("The AI response did not complete.");
  }
  if (!completed || refused) throw new Error("The AI response did not provide a complete summary.");
  return orderAiSummarySchema.parse(JSON.parse(text));
}
export function orderAiError(error: unknown): string {
  if (error instanceof GatewayError) {
    console.error("order summary gateway failure", { code: error.code, ids: error.ids, outcome: error.outcome });
    if (error.httpStatus === 402) return "AI summaries are unavailable until the workspace has AI credits.";
    if (error.httpStatus === 403) return "AI summaries are unavailable under the current workspace AI settings.";
    if (error.httpStatus === 429) return "AI summaries are temporarily busy. This order is still saved.";
  } else console.error("order summary failed", error instanceof Error ? error.message : "Unknown failure");
  return "The AI summary could not be completed. Your original order details are unchanged.";
}
