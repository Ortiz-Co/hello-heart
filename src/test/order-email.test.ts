import { describe, expect, it } from "vitest";
import { confirmationRecipients, eventsEmailRecipients, orderEmailRecipients } from "@/lib/order-email";

describe("order confirmation recipients", () => {
  it("sends automatic confirmations to every comma-separated Events email address", () => {
    expect(orderEmailRecipients(false, "maya@hh.com", "orders@hh.com", " events@ortizandco.com, rocky@ortizandco.com ")).toEqual([
      "maya@hh.com", "orders@hh.com", "events@ortizandco.com", "rocky@ortizandco.com",
    ]);
  });

  it("does not add Events addresses to manual summaries", () => {
    expect(orderEmailRecipients(true, "maya@hh.com", "orders@hh.com", "events@ortizandco.com, rocky@ortizandco.com")).toEqual(["maya@hh.com"]);
  });

  it("trims and deduplicates Events addresses and skips invalid entries", () => {
    expect(eventsEmailRecipients(" events@ortizandco.com, EVENTS@ortizandco.com, , invalid, rocky@ortizandco.com ")).toEqual([
      "events@ortizandco.com", "rocky@ortizandco.com",
    ]);
    expect(eventsEmailRecipients(null)).toEqual([]);
  });

  it("deduplicates Events copies against the team and client recipients", () => {
    expect(orderEmailRecipients(false, "maya@hh.com", "orders@hh.com", "MAYA@hh.com, orders@hh.com, events@ortizandco.com")).toEqual([
      "maya@hh.com", "orders@hh.com", "events@ortizandco.com",
    ]);
  });

  it("sends a manual summary only to the order team member, without client or company copies", () => {
    expect(orderEmailRecipients(true, "maya@hh.com", "orders@hh.com", "rocky@ortizandco.com")).toEqual(["maya@hh.com"]);
  });

  it("does not substitute a client or company address for a missing team member email", () => {
    expect(orderEmailRecipients(true, null, "orders@hh.com", "rocky@ortizandco.com")).toEqual([]);
  });

  it("keeps automatic confirmation copies unchanged", () => {
    expect(orderEmailRecipients(false, "maya@hh.com", "orders@hh.com", "rocky@ortizandco.com")).toEqual([
      "maya@hh.com", "orders@hh.com", "rocky@ortizandco.com",
    ]);
  });
  it("sends to the team member, the client's confirmation address and the Ortiz&Co. Events copy", () => {
    expect(confirmationRecipients("maya@hh.com", "orders@hh.com", "rockysegarra@icloud.com")).toEqual([
      "maya@hh.com",
      "orders@hh.com",
      "rockysegarra@icloud.com",
    ]);
  });

  it("skips missing addresses", () => {
    expect(confirmationRecipients("rocky@ortizandco.com", null, "rockysegarra@icloud.com")).toEqual([
      "rocky@ortizandco.com",
      "rockysegarra@icloud.com",
    ]);
  });

  it("sends each address only once", () => {
    expect(confirmationRecipients("Rocky@OrtizAndCo.com", "rocky@ortizandco.com", "rockysegarra@icloud.com")).toEqual([
      "Rocky@OrtizAndCo.com",
      "rockysegarra@icloud.com",
    ]);
  });
});
