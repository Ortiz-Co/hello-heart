import { describe, expect, it } from "vitest";
import { assertAdminShopAccess } from "@/lib/admin-shop-access";

describe("admin storefront access without a shop code", () => {
  it("allows an admin to view a company they manage", () => {
    expect(() => assertAdminShopAccess(true, true)).not.toThrow();
  });
  it("refuses a non-admin even when the company is visible", () => {
    expect(() => assertAdminShopAccess(false, true)).toThrow();
  });
  it("refuses an admin's request for an inaccessible company", () => {
    expect(() => assertAdminShopAccess(true, false)).toThrow();
  });
});
