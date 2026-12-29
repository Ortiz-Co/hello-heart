import { describe, expect, it, vi } from "vitest";
import { orderSummaryInput, orderSummarySourceKey } from "@/lib/order-ai";
import { generateOrderAiSummary } from "@/lib/order-ai.server";
const gateway = vi.hoisted(() => vi.fn());
vi.mock("@lovable.dev/ai-gateway", async original => ({
  ...await original<typeof import("@lovable.dev/ai-gateway")>(), streamResponse: gateway,
}));
const source = { order_items: [{ item_name: "Banner", quantity: 3 }, { item_name: "Table", quantity: 1 }], notes: "Advanced Warehouse Address\n123 Main St\nBoston\n\nNotes\nUse the side entrance.\n\nAdditional labor requested\nTwo people for booth setup.\n\nPayment\nJane — card ending 1234" };
describe("order AI input", () => {
  it("keeps exact ordered product names and quantities", () => {
    expect(orderSummaryInput(source).items).toEqual([{ name: "Banner", quantity: 3 }, { name: "Table", quantity: 1 }]);
  });
  it("includes labor requests and comments, but excludes payment and warehouse-address sections", () => {
    expect(orderSummaryInput(source).notes).toBe("Notes\nUse the side entrance.\n\nAdditional labor requested\nTwo people for booth setup.");
    expect(JSON.stringify(orderSummaryInput(source))).not.toContain("1234");
    expect(JSON.stringify(orderSummaryInput(source))).not.toContain("123 Main St");
  });
  it("normalizes line order but changes its saved-summary identity when items or comments change", () => {
    expect(orderSummarySourceKey(source)).toBe(orderSummarySourceKey({ ...source, order_items: [...source.order_items].reverse() }));
    expect(orderSummarySourceKey(source)).not.toBe(orderSummarySourceKey({ ...source, order_items: [{ item_name: "Banner", quantity: 4 }] }));
    expect(orderSummarySourceKey(source)).not.toBe(orderSummarySourceKey({ ...source, notes: "Different instructions" }));
  });
  it("keeps missing notes empty rather than making up a labor choice", () => {
    expect(orderSummaryInput({ order_items: [], notes: null }).notes).toBe("");
  });
});
it("consumes the complete typed stream into separate items, labor and comments sections", async () => {
  const expected = { items: "3 banners and 1 table.", labor: "Two people requested for booth setup.", comments: "Use the side entrance." };
  gateway.mockResolvedValueOnce((async function* () {
    yield { type: "response.output_text.delta", delta: JSON.stringify(expected) };
    yield { type: "response.completed" };
  })());
  expect(await generateOrderAiSummary(source)).toEqual(expected);
  expect(gateway.mock.calls[0]?.[0]).toMatchObject({ model: "openai/gpt-6-astra", text: { format: { type: "json_schema", strict: true } } });
});
it("never displays a partial stream as a finished summary", async () => {
  gateway.mockResolvedValueOnce((async function* () { yield { type: "response.output_text.delta", delta: "{}" }; })());
  await expect(generateOrderAiSummary(source)).rejects.toThrow("complete summary");
});
it("rejects a model refusal even when the stream ends normally", async () => {
  gateway.mockResolvedValueOnce((async function* () { yield { type: "response.refusal.done" }; yield { type: "response.completed" }; })());
  await expect(generateOrderAiSummary(source)).rejects.toThrow("complete summary");
});
