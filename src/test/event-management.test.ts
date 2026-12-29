import { describe, expect, it, vi } from "vitest";
import { fmtDate, fmtRange, isUpcoming, sortEventsByDate } from "@/lib/format";
import { emptyEvent, toEventPatch } from "@/components/app/event-form";
describe("event management", () => {
  it("moves a multi-day event to Past only after its final date", () => {
    vi.useFakeTimers();
    try {
      const event = { start_date: "2027-01-20", end_date: "2027-01-22" };
      vi.setSystemTime(new Date(2027, 0, 22, 23, 59));
      expect(isUpcoming(event)).toBe(true);
      vi.setSystemTime(new Date(2027, 0, 23, 0, 0));
      expect(isUpcoming(event)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
  it("uses the start date as the final date for a single-day event", () => {
    vi.useFakeTimers();
    try {
      const event = { start_date: "2027-01-21", end_date: null };
      vi.setSystemTime(new Date(2027, 0, 21, 12));
      expect(isUpcoming(event)).toBe(true);
      vi.setSystemTime(new Date(2027, 0, 22, 0, 0));
      expect(isUpcoming(event)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
  it("preserves month and TBD without a made-up start date", () => {
    const patch = toEventPatch({ ...emptyEvent, name: "HPA", date_label: "February TBD 2027" });
    expect(patch.start_date).toBeNull();
    expect(patch.date_label).toBe("February TBD 2027");
    expect(fmtRange(null, null, patch.date_label)).toBe("February TBD 2027");
  });
  it("replaces TBD wording when exact dates are confirmed", () => {
    const patch = toEventPatch({ ...emptyEvent, start_date: "2027-02-10", date_label: "February TBD 2027" });
    expect(patch.date_label).toBeNull();
    expect(fmtRange(patch.start_date, patch.end_date, patch.date_label)).toBe("February 10, 2027");
  });
  it("keeps unconfirmed events available but not removed events", () => {
    expect(isUpcoming({ start_date: null, end_date: null })).toBe(true);
    expect(isUpcoming({ start_date: null, end_date: null, archived: true })).toBe(false);
  });
  it("does not offer removed future events for ordering", () => {
    expect(isUpcoming({ start_date: "2099-01-20", end_date: null, archived: true })).toBe(false);
    expect(isUpcoming({ start_date: "2099-01-20", end_date: null, archived: false })).toBe(true);
  });
  it("stores warehouse delivery independently from required delivery", () => {
    const patch = toEventPatch({ ...emptyEvent, delivery_date: "2027-01-15", warehouse_delivery_date: "2027-01-10" });
    expect(patch.delivery_date).toBe("2027-01-15");
    expect(patch.warehouse_delivery_date).toBe("2027-01-10");
    expect(toEventPatch(emptyEvent).warehouse_delivery_date).toBeNull();
  });
  it("spells out months in single dates and event ranges", () => {
    expect(fmtDate("2027-01-08")).toBe("January 8, 2027");
    expect(fmtRange("2027-01-20", "2027-01-22")).toBe("January 20–22, 2027");
    expect(fmtRange("2027-01-30", "2027-02-02")).toBe("January 30 – February 2, 2027");
  });
});
describe("event date order", () => {
  it("lists events earliest first, with month-TBD events after that month's confirmed dates", () => {
    const ev = (name: string, start_date: string | null, date_label: string | null = null) => ({ name, start_date, date_label });
    const sorted = sortEventsByDate([
      ev("Year TBD", null, "TBD 2027"),
      ev("March show", "2027-03-02"),
      ev("Feb TBD B", null, "February TBD 2027"),
      ev("Late Feb", "2027-02-27"),
      ev("Feb TBD A", null, "February TBD 2027"),
      ev("January show", "2027-01-10"),
    ]).map((e) => e.name);
    expect(sorted).toEqual(["January show", "Late Feb", "Feb TBD A", "Feb TBD B", "March show", "Year TBD"]);
  });
});
