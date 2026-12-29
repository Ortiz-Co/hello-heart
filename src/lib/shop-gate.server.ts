import { useSession } from "@tanstack/react-start/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { issueShopPass, shopPassGrants } from "./shop-token.server";

// Remembers which companies' shops this browser has unlocked with the 4-digit code.
// Built per call: env is injected per request. SameSite=None so the preview iframe keeps the cookie.
function sessionConfig() {
  const password = process.env["SESSION_SECRET"];
  if (!password) throw new Error("The shop is not configured.");
  return {
    password,
    name: "shop-access",
    maxAge: 60 * 60 * 24 * 7,
    cookie: { httpOnly: true, secure: true, sameSite: "none" as const, path: "/" },
  };
}

type ShopSession = { clients?: string[] };

export function codeMatches(input: string, expected: string): boolean {
  const a = createHash("sha256").update(input, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b);
}

/** Open when this browser's cookie session or its signed pass (for browsers that block the cookie) covers the client. */
export async function hasShopAccess(clientId: string, pass?: string): Promise<boolean> {
  const config = sessionConfig();
  if (shopPassGrants(pass, clientId, config.password)) return true;
  const session = await useSession<ShopSession>(config);
  return (session.data.clients ?? []).includes(clientId);
}

export async function requireShopAccess(clientId: string, pass?: string): Promise<void> {
  if (!(await hasShopAccess(clientId, pass))) throw new Error("Please enter the shop code first.");
}

/** Remembers the unlock in the cookie session and returns a signed pass for browsers that drop the cookie. */
export async function grantShopAccess(clientId: string): Promise<string> {
  const config = sessionConfig();
  const session = await useSession<ShopSession>(config);
  const clients = Array.from(new Set([...(session.data.clients ?? []), clientId])).slice(-20);
  await session.update({ clients });
  return issueShopPass(clientId, config.password);
}

/** Forgets this browser's unlock for one company, so the code is needed again. */
export async function revokeShopAccess(clientId: string): Promise<void> {
  const session = await useSession<ShopSession>(sessionConfig());
  await session.update({ clients: (session.data.clients ?? []).filter((c) => c !== clientId) });
}
