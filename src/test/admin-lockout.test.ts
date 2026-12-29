import { describe, expect, it } from "vitest";
import { isLockedOut } from "@/lib/admin-lockout";

describe("admin code lockout", () => {
  it("allows tries below the limits", () => {
    expect(isLockedOut(4, 24)).toBe(false);
  });
  it("locks one address after 5 wrong codes", () => {
    expect(isLockedOut(5, 5)).toBe(true);
  });
  it("locks everyone after 25 wrong codes in total", () => {
    expect(isLockedOut(0, 25)).toBe(true);
  });
});
