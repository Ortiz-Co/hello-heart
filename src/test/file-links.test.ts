import { beforeAll, expect, it, vi } from "vitest";
import { linkIsValid, signFile } from "@/lib/files.server";

vi.mock("@vercel/blob", () => ({ del: vi.fn(), head: vi.fn() }));
beforeAll(() => vi.stubEnv("SESSION_SECRET", "unit-test-only"));

const now = Date.UTC(2027, 0, 1);
const path = "event-invoices/11111111-1111-4111-8111-111111111111/a.pdf";
const open = (url: string, at = now) => {
  const u = new URL(url, "https://x.test");
  return linkIsValid(decodeURIComponent(u.pathname.replace("/api/files/", "")), u.searchParams, at);
};

it("opens a signed link until it expires", () => {
  const url = signFile("event-invoices", path.slice("event-invoices/".length), "Invoice.pdf", now);
  expect(open(url)).toBe(true);
  expect(open(url, now + 13 * 60 * 60_000)).toBe(false);
});
it("refuses a link changed to another file, name or expiry", () => {
  const url = signFile("event-invoices", path.slice("event-invoices/".length), "Invoice.pdf", now);
  expect(open(url.replace("a.pdf", "b.pdf"))).toBe(false);
  expect(open(url.replace("Invoice", "Other"))).toBe(false);
  expect(open(url.replace(/e=\d+/, "e=9999999999"))).toBe(false);
  expect(open(url.replace(/&s=[^&]+/, ""))).toBe(false);
});
