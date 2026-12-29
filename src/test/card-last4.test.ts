import { describe, expect, it } from "vitest";
import { isValidCardLast4 } from "../lib/card-last4";

describe("member card ending", () => {
  it("accepts exactly four digits, including leading zeroes", () => {
    expect(isValidCardLast4("4821")).toBe(true);
    expect(isValidCardLast4("0042")).toBe(true);
    for (const value of ["123", "12345", "4111111111111111", "12ab", " 1234"]) {
      expect(isValidCardLast4(value)).toBe(false);
    }
  });
  it("allows leaving the optional card ending blank", () => {
    expect(isValidCardLast4("")).toBe(true);
  });
});