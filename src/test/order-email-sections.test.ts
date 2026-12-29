import { describe, expect, it } from "vitest";
import { orderEmailSections } from "@/lib/order-email";
import { warehouseAddressNotes } from "@/lib/warehouse-address";
import { additionalLaborNotes } from "@/lib/additional-labor";
import { appendPaymentNotes } from "@/lib/shop-payment";

describe("order email sections", () => {
  it("moves warehouse address into order information", () => {
    const notes = warehouseAddressNotes({ street: "123 Boggy Creek Rd", line2: "Suite 100", city: "Orlando", region: "FL", postalCode: "32824", country: "United States" }, "Keep boxes together.");
    expect(orderEmailSections(notes)).toMatchObject({ warehouseAddress: "123 Boggy Creek Rd\nSuite 100\nOrlando, FL, 32824\nUnited States", notes: "Keep boxes together." });
  });
  it("moves payment information out of customer Notes", () => {
    expect(orderEmailSections(appendPaymentNotes("Notes\nCustomer comment", { name: "Marla Segarra", credit_card_last4: "4444" }))).toMatchObject({ payment: "Marla Segarra — card ending 4444", notes: "Customer comment" });
  });
  it("keeps labor requests separate and preserves customer paragraphs", () => {
    const notes = additionalLaborNotes(true, "Two people for setup.\nPlease arrive early.", "Notes\nFirst paragraph.\n\nSecond paragraph.");
    expect(orderEmailSections(notes)).toMatchObject({ labor: "Two people for setup.\nPlease arrive early.", notes: "First paragraph.\n\nSecond paragraph." });
  });
  it("does not show generated information as Notes when the customer left Notes empty", () => {
    expect(orderEmailSections("Advanced Warehouse Address\n123 Sample Street\n\nPayment\nMarla — card ending 4444").notes).toBe("");
  });
  it("keeps older free-form comments and accepts empty notes", () => {
    expect(orderEmailSections("Original comment\nwith another line").notes).toBe("Original comment\nwith another line");
    expect(orderEmailSections(null)).toEqual({ warehouseAddress: "", payment: "", labor: "", notes: "" });
  });
});