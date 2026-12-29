import { describe, expect, it } from "vitest";
import { appendPaymentNotes, orderPaymentReference, paymentMemberLabel } from "@/lib/shop-payment";

describe("shop payment card references", () => {
  it("identifies the user with exactly the saved last four digits, including leading zeroes", () => {
    expect(paymentMemberLabel({ name: "Jordan Ellis", credit_card_last4: "0042" })).toBe("Jordan Ellis — card ending 0042");
  });
  it("does not invent a card for a user without one", () => {
    expect(paymentMemberLabel({ name: "Jordan Ellis", credit_card_last4: null })).toBe("Jordan Ellis — No card on file");
  });
  it("keeps the chosen payment reference alongside the warehouse address", () => {
    expect(appendPaymentNotes("Advanced Warehouse Address\n125 Trade Center Drive", { name: "Jordan Ellis", credit_card_last4: "4821" }))
      .toBe("Advanced Warehouse Address\n125 Trade Center Drive\n\nPayment\nJordan Ellis — card ending 4821");
  });
  it("reads the saved payment selection without replacing it with the ordering member", () => {
    expect(orderPaymentReference("Notes\nCall Marcus\n\nPayment\nJordan Ellis — card ending 0042"))
      .toBe("Jordan Ellis — card ending 0042");
  });
  it("does not invent payment details for older orders", () => {
    expect(orderPaymentReference(null)).toBeNull();
    expect(orderPaymentReference("Deliver to booth 42")).toBeNull();
  });
});