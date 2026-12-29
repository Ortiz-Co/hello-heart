import { describe, expect, it } from "vitest";
import { resolveAdminCompany } from "@/lib/admin-company";

const companies = [{ id: "hh", name: "Hello Heart" }, { id: "cr", name: "Hello Heart CR" }];
describe("shared admin company selection", () => {
  it("selects Hello Heart CR without mixing in Hello Heart", () => {
    expect(resolveAdminCompany(companies, "cr")).toEqual(companies[1]);
  });
  it("selects Hello Heart when switching back", () => {
    expect(resolveAdminCompany(companies, "hh")).toEqual(companies[0]);
  });
  it("defaults to an accessible company for missing or invalid selections", () => {
    expect(resolveAdminCompany(companies)).toEqual(companies[0]);
    expect(resolveAdminCompany(companies, "other")).toEqual(companies[0]);
    expect(resolveAdminCompany([], "cr")).toBeUndefined();
  });
});
