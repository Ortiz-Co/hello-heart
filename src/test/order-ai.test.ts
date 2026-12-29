import { afterEach, describe, expect, it, vi } from "vitest";
import { orderSummaryInput, orderSummarySourceKey } from "@/lib/order-ai";
import { generateOrderAiSummary } from "@/lib/order-ai.server";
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
const answer = (choice: unknown) =>
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ choices: [choice] })));
afterEach(() => vi.unstubAllGlobals());
it("reads a complete answer into separate items, labor and comments sections", async () => {
  const expected = { items: "3 banners and 1 table.", labor: "Two people requested for booth setup.", comments: "Use the side entrance." };
  answer({ finish_reason: "stop", message: { content: JSON.stringify(expected) } });
  expect(await generateOrderAiSummary(source)).toEqual(expected);
});
it("never shows a cut-off answer or a refusal as a finished summary", async () => {
  answer({ finish_reason: "length", message: { content: "{}" } });
  await expect(generateOrderAiSummary(source)).rejects.toThrow("complete summary");
  answer({ finish_reason: "stop", message: { content: null, refusal: "No" } });
  await expect(generateOrderAiSummary(source)).rejects.toThrow("complete summary");
});
