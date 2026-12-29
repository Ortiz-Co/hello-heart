import { describe, expect, it } from "vitest";
import { editableStock, orderEditSchema } from "@/lib/order-edit";

const draft = {
  details: { team_member_name: "Jordan Ellis", team_member_email: "", billing_code: "", shipping_carrier: "fedex", shipping_account: "12345", notes: "Deliver to booth 42" },
  lines: [{ line_id: "11111111-1111-4111-8111-111111111111", item_id: "22222222-2222-4222-8222-222222222222", quantity: 1 }],
};
describe("editing orders", () => {
  it("keeps at least one product", () => {
    expect(orderEditSchema.safeParse({ ...draft, lines: [] }).success).toBe(false);
  });
  it("rejects zero or fractional quantities", () => {
    for (const quantity of [0, 1.5]) {
      expect(orderEditSchema.safeParse({ ...draft, lines: draft.lines.map((line) => ({ ...line, quantity })) }).success).toBe(false);
    }
  });
  it("allows the order's already reserved stock in addition to remaining stock", () => {
    expect(editableStock(3, 2, false)).toBe(5);
  });
  it("allows a cancelled order to be edited without reserving stock", () => {
    expect(editableStock(0, 2, true)).toBe(100000);
  });
  it("accepts saved order details and quantities", () => {
    expect(orderEditSchema.parse(draft).details.notes).toBe("Deliver to booth 42");
  });
});