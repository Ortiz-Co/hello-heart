// Sends email through Resend. Server-only: reads RESEND_API_KEY.
import * as React from "react";
import { render } from "@react-email/render";
import { TEMPLATES } from "./registry";

const FROM = "Ortiz&Co. Events <noreply@notify.helloheart.ortizandco.com>";

export type SendTemplateEmailOptions = {
  templateData?: Record<string, unknown>;
  /** Resend sends only once per key within a day, so a retry can't send twice. */
  idempotencyKey: string;
  replyTo?: string;
};

/** Renders a template and sends it to one person. Throws when Resend does not accept it. */
export async function sendTemplateEmail(name: string, to: string, options: SendTemplateEmailOptions) {
  const apiKey = process.env["RESEND_API_KEY"];
  if (!apiKey) throw new Error("RESEND_API_KEY is not set");
  const template = TEMPLATES[name];
  if (!template) throw new Error(`There is no "${name}" email template`);
  const data = options.templateData ?? {};
  const element = React.createElement(template.component, data);
  // Test versions of the site send only to this address, so customers never get test emails.
  const testTo = process.env["VERCEL_ENV"] === "production" ? "" : process.env["TEST_EMAIL_TO"];
  if (process.env["VERCEL_ENV"] === "preview" && !testTo) throw new Error("Emails are off on the test version");
  const subject = typeof template.subject === "function" ? template.subject(data) : template.subject;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
      "idempotency-key": options.idempotencyKey,
    },
    body: JSON.stringify({
      from: process.env["EMAIL_FROM"] || FROM,
      to: [testTo || to],
      subject: testTo ? `[Test, for ${to}] ${subject}` : subject,
      html: await render(element),
      text: await render(element, { plainText: true }),
      ...(options.replyTo ? { reply_to: options.replyTo } : {}),
    }),
  });
  if (!response.ok) {
    const detail = (await response.json().catch(() => ({}))) as { name?: string };
    throw new Error(`Resend answered ${response.status} ${detail.name ?? ""}`.trim());
  }
}
