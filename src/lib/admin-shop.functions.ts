import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireMember } from "@/lib/auth-middleware";
import { grantShopAccess } from "@/lib/shop-gate.server";

/** Opens a shop for staff without its code, but only for a company they can see. */
export const openAdminShop = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((input: unknown) => z.object({ clientId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    if (!context.member.clientIds.includes(data.clientId)) {
      throw new Error("You do not have admin access to this shop.");
    }
    return { clientId: data.clientId, pass: await grantShopAccess(data.clientId) };
  });
