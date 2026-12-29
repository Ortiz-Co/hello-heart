import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sendOrderConfirmation } from "@/lib/order-email.server";
import { sendLovableEmail, EmailAPIError } from "@lovable.dev/email-js";

vi.mock("@lovable.dev/email-js", async (original) => ({
  ...await original<typeof import("@lovable.dev/email-js")>(),
  sendLovableEmail: vi.fn(),
}));
beforeEach(() => {
  vi.stubEnv("LOVABLE_API_KEY", "unit-test-only");
  vi.mocked(sendLovableEmail).mockReset();
  vi.mocked(sendLovableEmail).mockResolvedValue({ status: "sent" } as Awaited<ReturnType<typeof sendLovableEmail>>);
});

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            error: null,
            data: {
              order_number: 123,
              created_at: "2026-12-22",
              status: "submitted",
              tracking_number: null,
              team_member_name: "Test member",
              team_member_email: "member@example.com",
              shipping_carrier: "ups",
              shipping_account: "1234",
              billing_code: null,
              notes: null,
              clients: {
                name: "Test company",
                confirmation_email: "client@example.com",
                admin_groups: { events_email: "events@example.com, rocky@example.com, EVENTS@example.com" },
              },
              events: { name: "Test event", start_date: "2027-01-01", end_date: null, venue: null, city: null, booth: null, shipping_address: null, shipping_deadline: null },
              order_items: [],
            },
          }),
        }),
      }),
    }),
  },
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("sends confirmations individually to every Events recipient with the configured sender and reply-to", async () => {
  expect(await sendOrderConfirmation("test-order")).toEqual({ sent: true });
  const calls = vi.mocked(sendLovableEmail).mock.calls;
  expect(calls.map(([payload]) => payload.to)).toEqual(["member@example.com", "client@example.com", "events@example.com", "rocky@example.com"]);
  expect(calls[0]?.[0]).toMatchObject({
    sender_domain: "notify.helloheart.ortizandco.com",
    from: { name: "Ortiz&Co. Events", address: "noreply@notify.helloheart.ortizandco.com" },
    reply_to: "events@example.com", subject: "Order #123 confirmed – Test event", essential: true,
    idempotency_key: "order-confirmation-test-order-0",
  });
  expect(calls[0]?.[0].html).toContain("Order #");
  expect(calls[0]?.[0].text).toContain("Test event");
});

it("sends a manual summary only to the member and gives separate clicks separate send identities", async () => {
  expect(await sendOrderConfirmation("test-order", true)).toEqual({ sent: true });
  expect(await sendOrderConfirmation("test-order", true)).toEqual({ sent: true });
  const calls = vi.mocked(sendLovableEmail).mock.calls;
  expect(calls.map(([payload]) => payload.to)).toEqual(["member@example.com", "member@example.com"]);
  expect(calls[0]?.[0].subject).toBe("Order #123 summary – Test event");
  expect(calls[0]?.[0].idempotency_key).not.toBe(calls[1]?.[0].idempotency_key);
});

it("does not retry or bypass a suppressed recipient, but still sends the other confirmation copies", async () => {
  vi.mocked(sendLovableEmail).mockRejectedValueOnce(new EmailAPIError(403, "Suppressed", null, "recipient_suppressed"));
  expect(await sendOrderConfirmation("test-order")).toMatchObject({ sent: false });
  expect(sendLovableEmail).toHaveBeenCalledTimes(4);
});

it("reports an unverified domain without throwing away the saved order", async () => {
  vi.mocked(sendLovableEmail).mockRejectedValue(new EmailAPIError(403, "Domain not verified", null, "domain_not_verified"));
  expect(await sendOrderConfirmation("test-order", true)).toMatchObject({ sent: false });
  expect(sendLovableEmail).toHaveBeenCalledTimes(1);
});
