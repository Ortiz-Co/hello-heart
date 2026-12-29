import { describe, expect, it } from "vitest";
import { shopAddress, shopClientId } from "@/lib/shop-address";

describe("readable shop addresses", () => {
  it("uses hello-heart for Hello Heart without changing its internal identity", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    expect(shopAddress(id)).toBe("hello-heart");
    expect(shopClientId("hello-heart")).toBe(id);
    expect(shopClientId(id)).toBe(id);
  });
  it("uses hello-heart-cr for CR and keeps it separate", () => {
    const id = "22222222-2222-4222-8222-222222222222";
    expect(shopAddress(id)).toBe("hello-heart-cr");
    expect(shopClientId("hello-heart-cr")).toBe(id);
    expect(shopClientId(id)).toBe(id);
  });
  it("rejects invalid or unknown address names", () => {
    expect(shopClientId("unknown-shop")).toBeNull();
    expect(shopClientId("../admin")).toBeNull();
    expect(shopClientId("")).toBeNull();
  });
});