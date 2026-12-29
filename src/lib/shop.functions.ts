import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { friendlyErrors } from "@/lib/auth-middleware";
import { isRuleMessage, row, rows } from "@/lib/db.server";
import { assertUploaded, signFiles } from "@/lib/files.server";
import { sendOrderConfirmation } from "@/lib/order-email.server";
import { grantShopAccess, hasShopAccess, revokeShopAccess } from "@/lib/shop-gate.server";
import { checkShopCode, shopIsOpen } from "@/lib/shop.server";
import type { ShopAccess, ShopCatalog, ShopEvent, ShopItem } from "@/lib/shop-types";
import { appendPaymentNotes } from "@/lib/shop-payment";
import { warehouseAddressNotes } from "@/lib/warehouse-address";
import { additionalLaborNotes } from "@/lib/additional-labor";

// Public shop: no sign-in, but each company's shop opens only after its 4-digit code.
// Each function returns only fields that are safe for anyone to see.

const code = z.string().regex(/^\d{4}$/);
const pass = z.string().max(200).optional();

export const getShopAccess = createServerFn({ method: "GET" })
  .middleware([friendlyErrors])
  .inputValidator((d: unknown) => z.object({ clientId: z.string().uuid(), pass }).parse(d))
  .handler(async ({ data }): Promise<ShopAccess | null> => {
    const client = await row(
      `select c.name, c.logo_url, s.code from clients c left join client_shop_codes s on s.client_id = c.id where c.id = $1`,
      [data.clientId],
    );
    if (!client) return null;
    return {
      name: client.name,
      logo_url: client.logo_url,
      unlocked: !client.code || (await hasShopAccess(data.clientId, data.pass)),
    };
  });

/** Opens one company's shop from its own page. */
export const unlockShop = createServerFn({ method: "POST" })
  .middleware([friendlyErrors])
  .inputValidator((d: unknown) => z.object({ clientId: z.string().uuid(), code }).parse(d))
  .handler(async ({ data }): Promise<{ ok: false; locked: boolean } | { ok: true; pass: string }> => {
    const result = await checkShopCode(data.code, data.clientId);
    if (result.kind !== "shop") return { ok: false, locked: result.kind === "locked" };
    return { ok: true, pass: await grantShopAccess(result.clientId) };
  });

/** Opens whichever company's shop the typed code belongs to; codes are unique across companies. */
export const unlockPortal = createServerFn({ method: "POST" })
  .middleware([friendlyErrors])
  .inputValidator((d: unknown) => z.object({ code }).parse(d))
  .handler(async ({ data }) => {
    const result = await checkShopCode(data.code);
    if (result.kind !== "shop") return result;
    return { ...result, pass: await grantShopAccess(result.clientId) };
  });

/** Logs this browser out of a company's shop: the 4-digit code is needed again. */
export const lockShop = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ clientId: z.string().uuid() }).parse(d))
  .handler(async ({ data }): Promise<{ ok: true }> => {
    await revokeShopAccess(data.clientId);
    return { ok: true };
  });

async function assertShopOpen(clientId: string, shopPass: string | undefined) {
  if (!(await shopIsOpen(clientId, shopPass))) throw new Error("Please enter the shop code first.");
}

type RawItem = Omit<ShopItem, "image"> & { image_url: string | null; image_path: string | null };

function toShopItems(items: RawItem[]): ShopItem[] {
  const signed = signFiles("inventory-images", items.map((i) => i.image_path ?? ""));
  return items.map(({ image_url, image_path, ...rest }) => ({
    ...rest,
    image: (image_path ? signed[image_path] : undefined) ?? image_url,
  }));
}

export const getShopCatalog = createServerFn({ method: "GET" })
  .middleware([friendlyErrors])
  .inputValidator((d: unknown) => z.object({ clientId: z.string().uuid(), pass }).parse(d))
  .handler(async ({ data }): Promise<ShopCatalog | null> => {
    await assertShopOpen(data.clientId, data.pass);
    const raw = (await row("select shop_catalog($1) as catalog", [data.clientId]))?.catalog as
      | (Omit<ShopCatalog, "items"> & { items: RawItem[] })
      | null;
    if (!raw) return null;
    const cards = await rows<{ id: string; credit_card_last4: string | null }>(
      "select id, credit_card_last4 from team_members where client_id = $1 and active",
      [data.clientId],
    );
    const cardByMember = new Map(cards.map((m) => [m.id, m.credit_card_last4]));
    return {
      ...raw,
      team: raw.team.map((m) => ({ ...m, credit_card_last4: cardByMember.get(m.id) ?? null })),
      items: toShopItems(raw.items),
    };
  });

type RawEvent = Omit<ShopEvent, "documents" | "items"> & {
  documents: { id: string; name: string; kind: string; file_path: string }[];
  items: RawItem[];
};

export const getShopEvent = createServerFn({ method: "GET" })
  .middleware([friendlyErrors])
  .inputValidator((d: unknown) => z.object({ eventId: z.string().uuid(), pass }).parse(d))
  .handler(async ({ data }): Promise<ShopEvent | null> => {
    const raw = (await row("select shop_event($1) as event", [data.eventId]))?.event as RawEvent | null;
    if (!raw) return null;
    await assertShopOpen(raw.event.client_id, data.pass);
    const docs = signFiles("event-documents", raw.documents.map((d) => d.file_path));
    return {
      event: raw.event,
      documents: raw.documents.map((d) => ({ id: d.id, name: d.name, kind: d.kind, url: docs[d.file_path] ?? null })),
      items: toShopItems(raw.items),
    };
  });

/** Adds a document the customer's browser has just uploaded to one of their events. */
export const saveShopEventDocument = createServerFn({ method: "POST" })
  .middleware([friendlyErrors])
  .inputValidator((d: unknown) =>
    z
      .object({
        eventId: z.string().uuid(),
        clientId: z.string().uuid(),
        pass,
        name: z.string().min(1).max(300),
        path: z.string().max(300),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    await assertShopOpen(data.clientId, data.pass);
    const event = await row("select id from events where id = $1 and client_id = $2 and not archived", [
      data.eventId, data.clientId,
    ]);
    if (!event || !data.path.startsWith(`${data.eventId}/`)) throw new Error("This event is not available.");
    await assertUploaded("event-documents", data.path);
    const name = data.name.replace(/[\x00-\x1f]/g, "").slice(0, 200);
    await rows("insert into event_documents (event_id, name, kind, file_path) values ($1, $2, 'document', $3)", [
      data.eventId, name, data.path,
    ]);
    return { ok: true };
  });

const requiredText = z.string().trim().min(1).max(200);

const orderInput = z
  .object({
    eventId: z.string().uuid(),
    teamMemberId: z.string().uuid(),
    billingCodeId: z.string().uuid().nullable(),
    shippingCarrier: z.enum(["fedex", "ups"]),
    warehouseAddress: z.object({
      street: requiredText,
      line2: z.string().max(200),
      city: requiredText,
      region: requiredText,
      postalCode: requiredText,
      country: requiredText,
    }),
    paymentMemberId: z.string().uuid(),
    additionalLabor: z.enum(["yes", "no"]),
    laborComment: z.string().max(500),
    notes: z.string().max(2000),
    items: z
      .array(z.object({ itemId: z.string().uuid(), quantity: z.number().int().min(1).max(100000) }))
      .min(1)
      .max(500),
    pass: z.string().max(200).optional(),
  })
  .refine((d) => d.additionalLabor !== "yes" || d.laborComment.trim().length > 0, {
    message: "Additional labor comments are required.",
});

export const submitShopOrder = createServerFn({ method: "POST" })
  .middleware([friendlyErrors])
  .inputValidator((d: unknown) => orderInput.parse(d))
  .handler(async ({ data }) => {
    const ev = await row("select client_id from events where id = $1", [data.eventId]);
    if (!ev) return { ok: false as const, error: "This event is no longer open for orders." };
    await assertShopOpen(ev.client_id, data.pass);
    const paymentMember = await row<{ name: string; credit_card_last4: string | null }>(
      "select name, credit_card_last4 from team_members where id = $1 and client_id = $2 and active",
      [data.paymentMemberId, ev.client_id],
    );
    if (!paymentMember)
      return { ok: false as const, error: "That payment team member is no longer available. Choose another member." };
    const orderNotes = appendPaymentNotes(
      additionalLaborNotes(data.additionalLabor === "yes", data.laborComment, warehouseAddressNotes(data.warehouseAddress, data.notes)),
      paymentMember,
    ).slice(0, 4000);
    let placed: { id: string; order_number: number };
    try {
      placed = (await row("select shop_place_order($1, $2, $3, $4, $5, $6) as placed", [
        data.eventId,
        data.teamMemberId,
        data.billingCodeId,
        data.shippingCarrier,
        orderNotes,
        JSON.stringify(data.items.map((i) => ({ item_id: i.itemId, quantity: i.quantity }))),
      ]))!.placed;
    } catch (error) {
      if (isRuleMessage(error)) return { ok: false as const, error: error.message };
      throw error;
    }
    // The order is in, so this person's saved cart is done. Nothing after this may undo the order.
    await rows("delete from shop_carts where team_member_id = $1", [data.teamMemberId]).catch((error) =>
      console.error("clearing saved cart failed", error),
    );
    const { sent } = await sendOrderConfirmation(placed.id);
    return { ok: true as const, orderId: placed.id, orderNumber: placed.order_number, emailSent: sent };
  });

// Saved carts: each team member's picks are kept until they submit an order.
const cartOwner = z.object({ clientId: z.string().uuid(), teamMemberId: z.string().uuid(), pass });

async function assertCartOwner(clientId: string, teamMemberId: string, shopPass: string | undefined) {
  await assertShopOpen(clientId, shopPass);
  const member = await row("select id from team_members where id = $1 and client_id = $2 and active", [
    teamMemberId, clientId,
  ]);
  if (!member) throw new Error("That team member can't order here.");
}

export const getShopCart = createServerFn({ method: "GET" })
  .middleware([friendlyErrors])
  .inputValidator((d: unknown) => cartOwner.parse(d))
  .handler(async ({ data }): Promise<{ items: Record<string, number>; eventId: string | null }> => {
    await assertCartOwner(data.clientId, data.teamMemberId, data.pass);
    const cart = await row("select items, event_id from shop_carts where team_member_id = $1", [data.teamMemberId]);
    return { items: cart?.items ?? {}, eventId: cart?.event_id ?? null };
  });

export const saveShopCart = createServerFn({ method: "POST" })
  .middleware([friendlyErrors])
  .inputValidator((d: unknown) =>
    cartOwner
      .extend({
        eventId: z.string().uuid().nullable(),
        items: z.record(z.string().uuid(), z.number().int().min(1).max(100000)).refine((r) => Object.keys(r).length <= 500),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<{ ok: true }> => {
    await assertCartOwner(data.clientId, data.teamMemberId, data.pass);
    if (Object.keys(data.items).length === 0)
      await rows("delete from shop_carts where team_member_id = $1", [data.teamMemberId]);
    else
      await rows(
        `insert into shop_carts (team_member_id, client_id, event_id, items) values ($1, $2, $3, $4)
           on conflict (team_member_id) do update
             set client_id = excluded.client_id, event_id = excluded.event_id, items = excluded.items, updated_at = now()`,
        [data.teamMemberId, data.clientId, data.eventId, JSON.stringify(data.items)],
      );
    return { ok: true };
  });
