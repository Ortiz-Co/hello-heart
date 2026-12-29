import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Each admin area has its own 4-digit code; the typed code decides which area opens. Unlocks reuse the shop's cookie session and
// signed pass under the id "admin"; with signIn it also signs the browser into the shared admin login.
const ADMIN_GATE = "admin";

export const getAdminGate = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ pass: z.string().max(200).optional() }).parse(d))
  .handler(async ({ data }): Promise<{ unlocked: boolean; hasCode: boolean }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { hasShopAccess } = await import("@/lib/shop-gate.server");
    const { count, error } = await supabaseAdmin
      .from("admin_groups")
      .select("id", { count: "exact", head: true })
      .not("code", "is", null);
    if (error) {
      console.error("admin code lookup failed", error.message);
      throw new Error("This page could not load. Please try again.");
    }
    if (!count) return { unlocked: true, hasCode: false };
    return { unlocked: await hasShopAccess(ADMIN_GATE, data.pass), hasCode: true };
  });

type AdminSession = { access_token: string; refresh_token: string };

export const unlockAdmin = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ code: z.string().regex(/^\d{4}$/), signIn: z.boolean().optional() }).parse(d),
  )
  .handler(
    async ({ data }): Promise<{ ok: false; locked: boolean } | { ok: true; pass: string; session: AdminSession | null }> => {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { codeMatches, grantShopAccess } = await import("@/lib/shop-gate.server");
      const { adminCodeLocked, recordAdminCodeFailure, startAdminSession } = await import("@/lib/admin-login.server");
      if (await adminCodeLocked()) return { ok: false, locked: true };
      const { matchAdminGroup } = await import("@/lib/admin-groups");
      const { data: groups, error } = await supabaseAdmin.from("admin_groups").select("id, code, desk_email");
      if (error) throw new Error("This page could not load. Please try again.");
      const group = matchAdminGroup(data.code, groups ?? [], codeMatches);
      if (!group) {
        await recordAdminCodeFailure();
        return { ok: false, locked: false };
      }
      const pass = await grantShopAccess(ADMIN_GATE);
      const session = data.signIn ? await startAdminSession(group) : null;
      return { ok: true, pass, session };
    },
  );
