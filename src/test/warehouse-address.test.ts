import { describe, expect, it } from "vitest";
import { emptyWarehouseAddress, isWarehouseAddressComplete, warehouseAddressNotes } from "@/lib/warehouse-address";

describe("warehouse address order details", () => {
  it("requires street, city, state/province, postal code, and country while keeping line2 optional", () => {
    const valid = { street: "125 Trade Center Drive", line2: "", city: "Orlando", region: "FL", postalCode: "32819", country: "United States" };
    expect(isWarehouseAddressComplete(valid)).toBe(true);
    expect(isWarehouseAddressComplete({ ...valid, street: "   " })).toBe(false);
    expect(isWarehouseAddressComplete({ ...valid, city: "" })).toBe(false);
    expect(isWarehouseAddressComplete({ ...valid, region: "" })).toBe(false);
    expect(isWarehouseAddressComplete({ ...valid, postalCode: "" })).toBe(false);
    expect(isWarehouseAddressComplete({ ...valid, country: "" })).toBe(false);
  });

  it("includes every entered address field in the order payload", () => {
    expect(warehouseAddressNotes({
      street: " 125 Trade Center Drive ", line2: "Suite 200", city: "Orlando",
      region: "FL", postalCode: "32819", country: "United States",
    })).toBe("Advanced Warehouse Address\n125 Trade Center Drive\nSuite 200\nOrlando, FL, 32819\nUnited States");
  });

  it("keeps an unentered address empty", () => {
    expect(warehouseAddressNotes(emptyWarehouseAddress)).toBe("");
  });
  it("preserves special instructions alongside the warehouse address", () => {
    expect(warehouseAddressNotes({ ...emptyWarehouseAddress, street: "125 Trade Center Drive" }, " Deliver to booth 42. "))
      .toBe("Advanced Warehouse Address\n125 Trade Center Drive\n\nNotes\nDeliver to booth 42.");
  });
});