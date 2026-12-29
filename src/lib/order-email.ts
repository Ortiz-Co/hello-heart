// Builds order confirmation emails. Plain module: no server-only imports, so it can be tested.

export type OrderEmailData = {
  orderNumber: number;
  createdAt: string;
  clientName: string;
  teamMemberName: string;
  event: {
    name: string;
    startDate: string | null;
    dateLabel?: string | null;
    endDate: string | null;
    venue: string | null;
    city: string | null;
    booth: string | null;
    shippingAddress: string | null;
    shippingDeadline: string | null;
  };
  items: { name: string; category: string | null; quantity: number }[];
  shippingCarrier: string;
  shippingAccount: string;
  billingCode: string | null;
  notes: string | null;
  status?: string;
  trackingNumber?: string | null;
};

const EMAIL_RE = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

/** Events settings accept a comma-separated list, with duplicates removed. */
export function eventsEmailRecipients(emails: string | null | undefined): string[] {
  return confirmationRecipients(...(emails ?? "").split(","));
}

/** Team member, client confirmation address and the Ortiz&Co. Events copy; blanks and repeats dropped. */
export function confirmationRecipients(...emails: (string | null | undefined)[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of emails) {
    const e = (raw ?? "").trim();
    if (!EMAIL_RE.test(e)) continue;
    const key = e.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(e);
  }
  return out;
}

export function orderEmailRecipients(
  summaryOnly: boolean,
  teamEmail: string | null,
  clientEmail: string | null,
  eventsEmail: string | null | undefined,
): string[] {
  return summaryOnly
    ? confirmationRecipients(teamEmail)
    : confirmationRecipients(teamEmail, clientEmail, ...eventsEmailRecipients(eventsEmail));
}

export function lastFour(account: string): string {
  const s = account.trim();
  return s.length <= 4 ? s : `•••• ${s.slice(-4)}`;
}

/** Separate the structured sections saved by the order form, retaining free-form notes. */
export function orderEmailSections(notes: string | null) {
  const result = { warehouseAddress: "", payment: "", labor: "", notes: "" };
  const text = (notes ?? "").replace(/\r\n/g, "\n").trim();
  const headings = [...text.matchAll(/(?:^|\n\n)(Advanced Warehouse Address|Payment|Additional labor requested|Notes)\n/g)];
  if (!headings.length) return { ...result, notes: text };
  const customerNotes = [text.slice(0, headings[0]?.index ?? 0).trim()].filter(Boolean);
  for (const [index, heading] of headings.entries()) {
    const content = text.slice((heading.index ?? 0) + heading[0].length, headings[index + 1]?.index ?? text.length).trim();
    switch (heading[1]) {
      case "Advanced Warehouse Address": result.warehouseAddress = content; break;
      case "Payment": result.payment = content; break;
      case "Additional labor requested": result.labor = content || "Requested"; break;
      case "Notes": customerNotes.push(content); break;
    }
  }
  result.notes = customerNotes.join("\n\n");
  return result;
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtDate(d: string | null): string {
  if (!d) return "";
  const dt = new Date(d.length === 10 ? `${d}T12:00:00Z` : d);
  if (Number.isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function carrierName(c: string): string {
  return c === "fedex" ? "FedEx" : c === "ups" ? "UPS" : c;
}

export function renderOrderEmail(o: OrderEmailData, summaryOnly = false): { subject: string; html: string; text: string } {
  const sections = orderEmailSections(o.notes);
  const dates = o.event.endDate && o.event.endDate !== o.event.startDate
    ? `${fmtDate(o.event.startDate)} – ${fmtDate(o.event.endDate)}`
    : fmtDate(o.event.startDate) || o.event.dateLabel || "TBD";
  const place = [o.event.venue, o.event.city].filter(Boolean).join(", ");
  const total = o.items.reduce((n, i) => n + i.quantity, 0);
  const subject = `Order #${o.orderNumber} ${summaryOnly ? "summary" : "confirmed"} – ${o.event.name}`;
  const heading = `Order #${o.orderNumber} ${summaryOnly ? "summary" : "received"}`;

  const rows: [string, string][] = [
    ["Client", o.clientName],
    ["Team member", o.teamMemberName],
    ["Event", o.event.name],
    ["Dates", dates],
    ["Location", place],
    ["Booth", o.event.booth ?? ""],
    ["Ship to", o.event.shippingAddress ?? ""],
    ["Shipping deadline", fmtDate(o.event.shippingDeadline)],
    ["Shipping", `${carrierName(o.shippingCarrier)} ${lastFour(o.shippingAccount)}`],
    ["Billing code", o.billingCode ?? ""],
    ["Advanced Warehouse Address", sections.warehouseAddress],
    ["Payment Information", sections.payment],
    ["Additional labor requested", sections.labor],
    ...(summaryOnly ? [["Status", o.status ?? ""], ["Tracking #", o.trackingNumber ?? ""]] as [string, string][] : []),
  ];
  const shown = rows.filter(([, v]) => v.trim() !== "");

  const detailHtml = shown
    .map(
      ([k, v]) =>
        `<tr><td style="padding:4px 12px 4px 0;color:#6b7280;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:4px 0;white-space:pre-line">${esc(v)}</td></tr>`,
    )
    .join("");
  const itemsHtml = o.items
    .map(
      (i) =>
        `<tr><td style="padding:6px 0;border-bottom:1px solid #eee">${esc(i.name)}${i.category ? `<div style="color:#9ca3af;font-size:12px">${esc(i.category)}</div>` : ""}</td><td style="padding:6px 0;border-bottom:1px solid #eee;text-align:right">${i.quantity}</td></tr>`,
    )
    .join("");
  const notesHtml = sections.notes
    ? `<h3 style="font-size:14px;margin:24px 0 6px">Notes</h3><p style="margin:0;white-space:pre-line">${esc(sections.notes)}</p>`
    : "";

  const html = `<!doctype html><html><body style="margin:0;background:#ffffff;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#111827;font-size:14px;line-height:1.5">
<div style="max-width:600px;margin:0 auto;padding:32px 24px">
<p style="margin:0 0 4px;color:#6b7280;font-size:12px;letter-spacing:.08em;text-transform:uppercase">Ortiz&amp;Co. Events</p>
<h1 style="font-size:22px;margin:0 0 8px">${heading}</h1>
<p style="margin:0 0 24px;color:#374151">${summaryOnly ? `Here is the latest summary of your order for ${esc(o.event.name)}.` : `Thanks${o.teamMemberName ? `, ${esc(o.teamMemberName.split(" ")[0] ?? "")}` : ""}. We've got your order for ${esc(o.event.name)} and will be in touch if anything needs your attention.`}</p>
<table style="border-collapse:collapse;width:100%;margin-bottom:24px">${detailHtml}</table>
<h3 style="font-size:14px;margin:0 0 6px">Items (${total})</h3>
<table style="border-collapse:collapse;width:100%"><tr><th style="text-align:left;font-size:12px;color:#6b7280;padding-bottom:4px">Item</th><th style="text-align:right;font-size:12px;color:#6b7280;padding-bottom:4px">Qty</th></tr>${itemsHtml}</table>
${notesHtml}
<p style="margin:32px 0 0;color:#9ca3af;font-size:12px">Ortiz&amp;Co. Events · Submitted ${esc(fmtDate(o.createdAt))}</p>
</div></body></html>`;

  const text = [
    heading,
    "",
    ...shown.map(([k, v]) => `${k}: ${v}`),
    "",
    `Items (${total}):`,
    ...o.items.map((i) => `- ${i.quantity} × ${i.name}`),
    ...(sections.notes ? ["", "Notes:", sections.notes] : []),
    "",
    "Ortiz&Co. Events",
  ].join("\n");

  return { subject, html, text };
}
