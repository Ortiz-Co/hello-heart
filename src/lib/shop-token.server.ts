import { createHmac, timingSafeEqual } from "node:crypto";

// A signed "this browser entered the code" pass, used when the browser won't keep the shop cookie
// (for example inside the editor preview frame, where third-party cookies are blocked).
// Format: <clientId>.<expiry unix seconds>.<hmac>
export const SHOP_PASS_SECONDS = 60 * 60 * 24 * 7;

function sign(body: string, secret: string): string {
  return createHmac("sha256", secret).update(`shop-pass:${body}`).digest("base64url");
}

export function issueShopPass(clientId: string, secret: string, now = Date.now()): string {
  const body = `${clientId}.${Math.floor(now / 1000) + SHOP_PASS_SECONDS}`;
  return `${body}.${sign(body, secret)}`;
}

export function shopPassGrants(pass: string | undefined, clientId: string, secret: string, now = Date.now()): boolean {
  if (!pass) return false;
  const parts = pass.split(".");
  if (parts.length !== 3) return false;
  const [id, exp, mac] = parts as [string, string, string];
  if (id !== clientId || !/^\d+$/.test(exp) || Number(exp) * 1000 < now) return false;
  const expected = Buffer.from(sign(`${id}.${exp}`, secret));
  const given = Buffer.from(mac);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
