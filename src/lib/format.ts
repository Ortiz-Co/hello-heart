import { format, parseISO } from "date-fns";

export function fmtDate(d: string | null | undefined, pattern = "MMMM d, yyyy") {
  if (!d) return "—";
  return format(parseISO(d), pattern);
}

export function fmtDateTime(d: string | null | undefined) {
  if (!d) return "—";
  return format(parseISO(d), "MMMM d, yyyy 'at' h:mm a");
}

export function fmtRange(start: string | null | undefined, end: string | null | undefined, dateLabel?: string | null) {
  if (!start) return dateLabel || "TBD";
  if (!end || end === start) return fmtDate(start);
  const s = parseISO(start);
  const e = parseISO(end);
  if (s.getFullYear() === e.getFullYear() && s.getMonth() === e.getMonth()) {
    return `${format(s, "MMMM d")}–${format(e, "d, yyyy")}`;
  }
  if (s.getFullYear() === e.getFullYear()) {
    return `${format(s, "MMMM d")} – ${format(e, "MMMM d, yyyy")}`;
  }
  return `${fmtDate(start)} – ${fmtDate(end)}`;
}

export function todayISO() {
  return format(new Date(), "yyyy-MM-dd");
}

export function isUpcoming(ev: { start_date: string | null; end_date: string | null; archived?: boolean }) {
  const end = ev.end_date ?? ev.start_date;
  return !ev.archived && (end === null || end >= todayISO());
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/**
 * Sortable date key for an event. Confirmed dates sort by start date; a month-and-TBD
 * label sorts after that month's confirmed dates, a year-only TBD after that year,
 * and anything without a recognisable date last.
 */
export function eventDateKey(ev: { start_date: string | null; date_label?: string | null }) {
  if (ev.start_date) return ev.start_date;
  const label = (ev.date_label ?? "").toLowerCase();
  const year = /\b(\d{4})\b/.exec(label)?.[1];
  if (!year) return "9999";
  const month = MONTHS.findIndex((m) => label.includes(m));
  return month < 0 ? `${year}-99` : `${year}-${String(month + 1).padStart(2, "0")}-99`;
}

/** Events in date order (earliest first), by name within the same date. */
export function sortEventsByDate<T extends { name: string; start_date: string | null; date_label?: string | null }>(events: readonly T[]) {
  return [...events].sort((a, b) => eventDateKey(a).localeCompare(eventDateKey(b)) || a.name.localeCompare(b.name));
}

export function errorMessage(e: unknown) {
  if (e instanceof Error) return e.message;
  if (e && typeof e === "object" && "message" in e && typeof e.message === "string") return e.message;
  return "Something went wrong. Please try again.";
}
