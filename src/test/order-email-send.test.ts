import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sendOrderConfirmation } from "@/lib/order-email.server";

vi.mock("@/lib/db.server", () => ({
  row: async () => ({
    order_number: 123,
    created_at: "2026-12-22T15:00:00.000Z",
    status: "submitted",
    tracking_number: null,
    team_member_name: "Test member",
    team_member_email: "member@example.com",
    shipping_carrier: "ups",
    shipping_account: "1234",
    billing_code: null,
    notes: null,
    client: { name: "Test company", confirmation_email: "client@example.com" },
    event: { name: "Test event", start_date: "2027-01-01", end_date: null, date_label: null, venue: null, city: null, booth: null, shipping_address: null, shipping_deadline: null },
    events_email: "events@example.com, rocky@example.com, EVENTS@example.com",
    order_items: [],
  }),
}));

const send = vi.fn();
const sent = () =>
  send.mock.calls.map(([, init]) => ({
    ...(JSON.parse(init.body) as { to: string[]; from: string; reply_to: string; subject: string; html: string; text: string }),
    key: (init.headers as Record<string, string>)["idempotency-key"],
  }));

beforeEach(() => {
  vi.stubEnv("RESEND_API_KEY", "unit-test-only");
  vi.stubEnv("VERCEL_ENV", "production");
  send.mockReset().mockImplementation(async () => Response.json({ id: "1" }));
  vi.stubGlobal("fetch", send);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("sends confirmations one by one to everyone, with the events address for replies", async () => {
  expect(await sendOrderConfirmation("test-order")).toEqual({ sent: true });
  expect(sent().map((m) => m.to[0])).toEqual(["member@example.com", "client@example.com", "events@example.com", "rocky@example.com"]);
  expect(sent()[0]).toMatchObject({
    from: "Ortiz&Co. Events <noreply@notify.helloheart.ortizandco.com>",
    reply_to: "events@example.com",
    subject: "Order #123 confirmed – Test event",
    key: "order-confirmation-test-order-0",
  });
  expect(sent()[0]?.html).toContain("Order #");
  expect(sent()[0]?.text).toContain("Test event");
});

it("sends a manual summary only to the team member, and each click is a new email", async () => {
  expect(await sendOrderConfirmation("test-order", true)).toEqual({ sent: true });
  expect(await sendOrderConfirmation("test-order", true)).toEqual({ sent: true });
  expect(sent().map((m) => m.to[0])).toEqual(["member@example.com", "member@example.com"]);
  expect(sent()[0]?.subject).toBe("Order #123 summary – Test event");
  expect(sent()[0]?.key).not.toBe(sent()[1]?.key);
});

it("still sends the other copies when one is refused, and says so", async () => {
  send.mockImplementationOnce(async () => Response.json({ name: "validation_error" }, { status: 403 }));
  expect(await sendOrderConfirmation("test-order")).toMatchObject({ sent: false });
  expect(send).toHaveBeenCalledTimes(4);
});

it("never emails real people while testing", async () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  expect(await sendOrderConfirmation("test-order")).toMatchObject({ sent: false });
  expect(send).not.toHaveBeenCalled();
  vi.stubEnv("TEST_EMAIL_TO", "tester@example.com");
  expect(await sendOrderConfirmation("test-order")).toEqual({ sent: true });
  expect(new Set(sent().map((m) => m.to[0]))).toEqual(new Set(["tester@example.com"]));
  vi.stubEnv("VERCEL_ENV", "production");
  expect(await sendOrderConfirmation("test-order")).toEqual({ sent: true });
  expect(new Set(sent().map((m) => m.to[0]))).toEqual(new Set(["tester@example.com"]));
});
