// Order summaries through Vercel's AI Gateway. Off until AI_GATEWAY_API_KEY is set.
import { ORDER_SUMMARY_INSTRUCTIONS, orderAiSummarySchema, orderSummaryInput, type OrderSummarySource } from "./order-ai";

export const aiIsOn = () => Boolean(process.env["AI_GATEWAY_API_KEY"]);

class GatewayError extends Error {
  constructor(readonly status: number) {
    super(`AI Gateway answered ${status}`);
  }
}

const text = { type: "string" };

export async function generateOrderAiSummary(source: OrderSummarySource) {
  const response = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
    method: "POST",
    signal: AbortSignal.timeout(45_000),
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${process.env["AI_GATEWAY_API_KEY"]}`,
    },
    body: JSON.stringify({
      model: process.env["AI_MODEL"] || "openai/gpt-6-astra",
      messages: [
        { role: "system", content: ORDER_SUMMARY_INSTRUCTIONS },
        { role: "user", content: JSON.stringify(orderSummaryInput(source)) },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "order_summary",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["items", "labor", "comments"],
            properties: { items: text, labor: text, comments: text },
          },
        },
      },
    }),
  });
  if (!response.ok) throw new GatewayError(response.status);
  const { choices } = (await response.json()) as {
    choices?: { finish_reason?: string; message?: { content?: string | null; refusal?: string | null } }[];
  };
  const answer = choices?.[0];
  if (answer?.finish_reason !== "stop" || answer.message?.refusal || !answer.message?.content) {
    throw new Error("The AI response did not provide a complete summary.");
  }
  return orderAiSummarySchema.parse(JSON.parse(answer.message.content));
}

export function orderAiError(error: unknown): string {
  console.error("order summary failed", error instanceof Error ? error.message : "unknown");
  if (error instanceof GatewayError) {
    if (error.status === 402) return "AI summaries are unavailable until the account has AI credits.";
    if (error.status === 429) return "AI summaries are temporarily busy. This order is still saved.";
  }
  return "The AI summary could not be completed. Your original order details are unchanged.";
}
