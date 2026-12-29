import { describe, expect, it } from "vitest";
import { issueShopPass, SHOP_PASS_SECONDS, shopPassGrants } from "@/lib/shop-token.server";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const SECRET = "test-secret-test-secret-test-secret";

describe("shop pass", () => {
  it("opens the shop it was issued for", () => {
    expect(shopPassGrants(issueShopPass(A, SECRET), A, SECRET)).toBe(true);
  });
  it("does not open another company's shop", () => {
    expect(shopPassGrants(issueShopPass(A, SECRET), B, SECRET)).toBe(false);
  });
  it("stops working after 7 days", () => {
    const now = Date.now();
    const pass = issueShopPass(A, SECRET, now);
    expect(shopPassGrants(pass, A, SECRET, now + (SHOP_PASS_SECONDS + 1) * 1000)).toBe(false);
  });
  it("rejects a pass that was edited or signed with another secret", () => {
    const pass = issueShopPass(A, SECRET);
    const [, exp, mac] = pass.split(".");
    expect(shopPassGrants(`${B}.${exp}.${mac}`, B, SECRET)).toBe(false);
    expect(shopPassGrants(issueShopPass(A, "other-secret"), A, SECRET)).toBe(false);
    expect(shopPassGrants(undefined, A, SECRET)).toBe(false);
  });
});
