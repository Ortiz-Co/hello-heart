import { describe, expect, it } from "vitest";
import { shouldEnterShopCode } from "@/lib/shop-pass";

describe("Shop entry code screen", () => {
  it("requires the code when Shop is clicked even with existing access", () => {
    expect(shouldEnterShopCode(true, true)).toBe(true);
  });
  it("requires the code when there is no existing access", () => {
    expect(shouldEnterShopCode(false, false)).toBe(true);
  });
  it("allows continued shopping after entering the code", () => {
    expect(shouldEnterShopCode(true, false)).toBe(false);
  });
});