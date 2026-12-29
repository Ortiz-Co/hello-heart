// Who may open a company's shop, and the limits on guessing codes.
import { getRequestIP } from "@tanstack/react-start/server";
import { row, rows } from "./db.server";
import { isLockedOut, LOCK_WINDOW_MINUTES } from "./code-lockout";
import { codeMatches, hasShopAccess } from "./shop-gate.server";

/** Open when the company has no code, or this browser already entered it. */
export async function shopIsOpen(clientId: string, pass: string | undefined): Promise<boolean> {
  const found = await row("select code from client_shop_codes where client_id = $1", [clientId]);
  return !found?.code || hasShopAccess(clientId, pass);
}

function callerIp(): string {
  try {
    return getRequestIP({ xForwardedFor: true }) ?? "";
  } catch {
    return "";
  }
}

export type CodeResult = { kind: "shop"; clientId: string } | { kind: "wrong" } | { kind: "locked" };

/** Finds the company a typed code opens. Too many wrong codes pause further tries for a while. */
export async function checkShopCode(code: string, onlyClient?: string): Promise<CodeResult> {
  const ip = callerIp();
  const fails = await row<{ mine: number; everyone: number }>(
    `select count(*) filter (where ip = $1) as mine, count(*) as everyone
       from code_attempts where created_at > now() - make_interval(mins => $2)`,
    [ip, LOCK_WINDOW_MINUTES],
  );
  if (isLockedOut(fails?.mine ?? 0, fails?.everyone ?? 0)) return { kind: "locked" };
  const codes = await rows<{ client_id: string; code: string }>("select client_id, code from client_shop_codes");
  // Compares every code, so the time taken doesn't hint at which one matched.
  const matches = codes.filter((c) => codeMatches(code, c.code));
  const match = matches.find((c) => !onlyClient || c.client_id === onlyClient);
  if (match) return { kind: "shop", clientId: match.client_id };
  await rows("delete from code_attempts where created_at < now() - interval '1 day'");
  await rows("insert into code_attempts (ip) values ($1)", [ip]);
  return { kind: "wrong" };
}
