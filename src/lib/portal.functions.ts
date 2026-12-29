import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { portalDestination } from "./portal-entry";

export const unlockPortal = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ code: z.string().regex(/^\d{4}$/) }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { codeMatches, grantShopAccess } = await import("./shop-gate.server");
    const { matchAdminGroup } = await import("./admin-groups");
    const { adminCodeLocked, recordAdminCodeFailure, startAdminSession } = await import("./admin-login.server");
    const [groups, shops] = await Promise.all([
      supabaseAdmin.from("admin_groups").select("id, code, desk_email"),
      supabaseAdmin.from("client_shop_codes").select("client_id, code"),
    ]);
    if (groups.error || shops.error) throw new Error("The portal could not open. Please try again.");
    const admin = matchAdminGroup(data.code, groups.data ?? [], codeMatches);
    const shop = matchAdminGroup(data.code, shops.data ?? [], codeMatches);
    const destination = portalDestination(!!admin, shop?.client_id ?? null);
    if (destination === "admin" && admin) {
      if (await adminCodeLocked()) return { kind: "locked" as const };
      const session = await startAdminSession(admin);
      return { kind: "admin" as const, session, pass: await grantShopAccess("admin") };
    }
    if (destination === "shop" && shop) {
      return { kind: "shop" as const, clientId: shop.client_id, pass: await grantShopAccess(shop.client_id) };
    }
    if (await adminCodeLocked()) return { kind: "locked" as const };
    await recordAdminCodeFailure();
    return { kind: "wrong" as const };
  });