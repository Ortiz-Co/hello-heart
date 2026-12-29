import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdminShopAccess } from "@/lib/admin-shop-access";

/** Open a shop only after checking staff role and company visibility as the caller. */
export const openAdminShop = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ clientId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: admin, error: adminError } = await context.supabase.rpc("is_admin");
    if (adminError) throw new Error("Your admin access could not be checked. Please try again.");
    assertAdminShopAccess(!!admin, true);
    const { data: company, error } = await context.supabase.from("clients").select("id").eq("id", data.clientId).maybeSingle();
    if (error) throw new Error("The shop could not open. Please try again.");
    assertAdminShopAccess(!!admin, !!company);
    const { grantShopAccess } = await import("@/lib/shop-gate.server");
    return { clientId: data.clientId, pass: await grantShopAccess(data.clientId) };
  });
