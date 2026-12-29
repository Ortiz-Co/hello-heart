import { describe, expect, it } from "vitest";
import { portalDestination } from "@/lib/portal-entry";
describe("shared portal entrance", () => {
  it("opens admin for an admin code", () => expect(portalDestination(true, null)).toBe("admin"));
  it("opens the matched company shop for its code", () => expect(portalDestination(false, "company-cr")).toBe("shop"));
  it("does not open either area for an unknown code", () => expect(portalDestination(false, null)).toBeNull());
});