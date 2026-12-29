import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { ShopAccess, ShopCatalog, ShopEvent, ShopItem } from "@/lib/shop-types";
import { eventDocumentType } from "@/lib/event-document";
import { appendPaymentNotes } from "@/lib/shop-payment";
import { warehouseAddressNotes } from "@/lib/warehouse-address";
import { additionalLaborNotes } from "@/lib/additional-labor";

// Public shop: no sign-in, but each company's shop opens only after its 4-digit code.
// Each function returns only fields that are safe for anyone to see.

export const getShopAccess = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ clientId: z.string().uuid(), pass: z.string().max(200).optional() }).parse(d))
  .handler(async ({ data }): Promise<ShopAccess | null> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { hasShopAccess } = await import("@/lib/shop-gate.server");
    const { data: client, error } = await supabaseAdmin
      .from("clients")
      .select("name, logo_url, client_shop_codes(code)")
      .eq("id", data.clientId)
      .maybeSingle();
    if (error) {
      console.error("shop access lookup failed", error.message);
      throw new Error("The shop could not load. Please try again.");
    }
    if (!client) return null;
    const needsCode = !!client.client_shop_codes?.code;
    return {
      name: client.name,
      logo_url: client.logo_url,
      unlocked: !needsCode || (await hasShopAccess(data.clientId, data.pass)),
    };
  });

export const unlockShop = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ clientId: z.string().uuid(), code: z.string().regex(/^\d{4}$/) }).parse(d))
  .handler(async ({ data }): Promise<{ ok: false } | { ok: true; pass: string }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { codeMatches, grantShopAccess } = await import("@/lib/shop-gate.server");
    const { data: row } = await supabaseAdmin
      .from("client_shop_codes")
      .select("code")
      .eq("client_id", data.clientId)
      .maybeSingle();
    if (!row || !codeMatches(data.code, row.code)) return { ok: false };
    const pass = await grantShopAccess(data.clientId);
    return { ok: true, pass };
  });

/** Opens whichever company's shop the typed code belongs to; shop codes are unique across companies. */
export const unlockShopByCode = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ code: z.string().regex(/^\d{4}$/) }).parse(d))
  .handler(async ({ data }): Promise<{ ok: false } | { ok: true; clientId: string; pass: string }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { codeMatches, grantShopAccess } = await import("@/lib/shop-gate.server");
    const { matchAdminGroup } = await import("@/lib/admin-groups");
    const { data: rows, error } = await supabaseAdmin.from("client_shop_codes").select("client_id, code");
    if (error) {
      console.error("shop code lookup failed", error.message);
      throw new Error("The shop could not load. Please try again.");
    }
    const match = matchAdminGroup(data.code, rows ?? [], codeMatches);
    if (!match) return { ok: false };
    const pass = await grantShopAccess(match.client_id);
    return { ok: true, clientId: match.client_id, pass };
  });

/** Logs this browser out of a company's shop: the 4-digit code is needed again. */
export const lockShop = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ clientId: z.string().uuid() }).parse(d))
  .handler(async ({ data }): Promise<{ ok: true }> => {
    const { revokeShopAccess } = await import("@/lib/shop-gate.server");
    await revokeShopAccess(data.clientId);
    return { ok: true };
  });

/** Lets the shop open when the company has no code, or this browser already entered it. */
async function assertShopOpen(clientId: string, pass: string | undefined) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { requireShopAccess } = await import("@/lib/shop-gate.server");
  const { data } = await supabaseAdmin.from("client_shop_codes").select("code").eq("client_id", clientId).maybeSingle();
  if (data?.code) await requireShopAccess(clientId, pass);
}

export const getShopCatalog = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ clientId: z.string().uuid(), pass: z.string().max(200).optional() }).parse(d))
  .handler(async ({ data }): Promise<ShopCatalog | null> => {
    const { signPaths } = await import("@/lib/shop.server");
    const { supabaseAdmin: supabase } = await import("@/integrations/supabase/client.server");
    await assertShopOpen(data.clientId, data.pass);
    const { data: row, error } = await supabase.rpc("shop_catalog", { p_client_id: data.clientId });
    if (error) {
      console.error("shop_catalog failed", error.message);
      throw new Error("The shop could not load. Please try again.");
    }
    if (!row) return null;
    const raw = row as unknown as Omit<ShopCatalog, "items"> & { items: RawItem[] };
    const { data: cards, error: cardsError } = await supabase.from("team_members")
      .select("id, credit_card_last4").eq("client_id", data.clientId).eq("active", true);
    if (cardsError) throw new Error("The payment options could not load. Please try again.");
    const cardByMember = new Map((cards ?? []).map((member) => [member.id, member.credit_card_last4]));
    const images = await signPaths("inventory-images", raw.items.map((i) => i.image_path ?? ""));
    return { ...raw, team: raw.team.map((member) => ({ ...member, credit_card_last4: cardByMember.get(member.id) ?? null })), items: raw.items.map((i) => toShopItem(i, images)) };
  });

type RawItem = Omit<ShopItem, "image"> & { image_url: string | null; image_path: string | null };

function toShopItem({ image_url, image_path, ...rest }: RawItem, signed: Record<string, string>): ShopItem {
  return { ...rest, image: (image_path ? signed[image_path] : undefined) ?? image_url };
}

type RawEvent = Omit<ShopEvent, "documents" | "items"> & {
  documents: { id: string; name: string; kind: string; file_path: string }[];
  items: RawItem[];
};

export const getShopEvent = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ eventId: z.string().uuid(), pass: z.string().max(200).optional() }).parse(d))
  .handler(async ({ data }): Promise<ShopEvent | null> => {
    const { signPaths } = await import("@/lib/shop.server");
    const { supabaseAdmin: supabase } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabase.rpc("shop_event", { p_event_id: data.eventId });
    if (error) {
      console.error("shop_event failed", error.message);
      throw new Error("This event could not load. Please try again.");
    }
    if (!row) return null;
    const raw = row as unknown as RawEvent;
    await assertShopOpen(raw.event.client_id, data.pass);
    const [images, docs] = await Promise.all([
      signPaths("inventory-images", raw.items.map((i) => i.image_path ?? "")),
      signPaths("event-documents", raw.documents.map((d) => d.file_path)),
    ]);
    return {
      event: raw.event,
      documents: raw.documents.map((d) => ({ id: d.id, name: d.name, kind: d.kind, url: docs[d.file_path] ?? null })),
      items: raw.items.map((i) => toShopItem(i, images)),
    };
  });

export const uploadShopEventDocument = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => {
    if (!(input instanceof FormData)) throw new Error("Choose a document to upload.");
    const fields = z.object({ eventId: z.string().uuid(), clientId: z.string().uuid(), pass: z.string().max(200).optional() }).parse({
      eventId: input.get("eventId"), clientId: input.get("clientId"), pass: input.get("pass") ?? undefined,
    });
    const file = input.get("file");
    if (!(file instanceof File)) throw new Error("Choose a document to upload.");
    const contentType = eventDocumentType(file.name, file.size);
    return { ...fields, file, contentType };
  })
  .handler(async ({ data }) => {
    await assertShopOpen(data.clientId, data.pass);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: event, error: eventError } = await supabaseAdmin.from("events").select("id").eq("id", data.eventId).eq("client_id", data.clientId).maybeSingle();
    if (eventError || !event) throw new Error("This event is not available.");
    const name = data.file.name.replace(/[\x00-\x1f]/g, "").slice(0, 200);
    const path = `${event.id}/${crypto.randomUUID()}-${name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const bucket = supabaseAdmin.storage.from("event-documents");
    const { error: uploadError } = await bucket.upload(path, await data.file.arrayBuffer(), { contentType: data.contentType, upsert: false });
    if (uploadError) throw new Error("The document could not upload. Please try again.");
    const { error: saveError } = await supabaseAdmin.from("event_documents").insert({ event_id: event.id, name, kind: "document", file_path: path });
    if (saveError) {
      await bucket.remove([path]);
      throw new Error("The document could not be saved. Please try again.");
    }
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
  .inputValidator((d: unknown) => orderInput.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: ev } = await supabaseAdmin.from("events").select("client_id").eq("id", data.eventId).maybeSingle();
    if (!ev) return { ok: false as const, error: "This event is no longer open for orders." };
    await assertShopOpen(ev.client_id, data.pass);
    const { data: paymentMember, error: paymentError } = await supabaseAdmin.from("team_members")
      .select("name, credit_card_last4").eq("id", data.paymentMemberId)
      .eq("client_id", ev.client_id).eq("active", true).maybeSingle();
    if (paymentError || !paymentMember) return { ok: false as const, error: "That payment team member is no longer available. Choose another member." };
    const orderNotes = appendPaymentNotes(
      additionalLaborNotes(data.additionalLabor === "yes", data.laborComment, warehouseAddressNotes(data.warehouseAddress, data.notes)),
      paymentMember,
    ).slice(0, 4000);
    const { data: res, error } = await supabaseAdmin.rpc("shop_place_order", {
      p_event_id: data.eventId,
      p_team_member_id: data.teamMemberId,
      p_billing_code_id: data.billingCodeId as string,
      p_shipping_carrier: data.shippingCarrier,
      p_notes: orderNotes,
      p_items: data.items.map((i) => ({ item_id: i.itemId, quantity: i.quantity })),
    });
    const placed = res as unknown as { id: string; order_number: number } | null;
    if (error || !placed) {
      return { ok: false as const, error: error?.message ?? "The order could not be placed." };
    }
    // The order is in, so this person's saved cart is done.
    const { error: clearError } = await supabaseAdmin.from("shop_carts").delete().eq("team_member_id", data.teamMemberId);
    if (clearError) console.error("clearing saved cart failed", clearError.message);
    const { sendOrderConfirmation } = await import("@/lib/order-email.server");
    const { sent } = await sendOrderConfirmation(placed.id);
    return { ok: true as const, orderId: placed.id, orderNumber: placed.order_number, emailSent: sent };
  });

// Saved carts: each team member's picks are kept until they submit an order.
const cartOwner = z.object({
  clientId: z.string().uuid(),
  teamMemberId: z.string().uuid(),
  pass: z.string().max(200).optional(),
});

async function assertCartOwner(clientId: string, teamMemberId: string, pass: string | undefined) {
  await assertShopOpen(clientId, pass);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("team_members")
    .select("id")
    .eq("id", teamMemberId)
    .eq("client_id", clientId)
    .eq("active", true)
    .maybeSingle();
  if (!data) throw new Error("That team member can't order here.");
}

export const getShopCart = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => cartOwner.parse(d))
  .handler(async ({ data }): Promise<{ items: Record<string, number>; eventId: string | null }> => {
    await assertCartOwner(data.clientId, data.teamMemberId, data.pass);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin
      .from("shop_carts")
      .select("items, event_id")
      .eq("team_member_id", data.teamMemberId)
      .maybeSingle();
    if (error) {
      console.error("loading saved cart failed", error.message);
      throw new Error("Your saved cart could not load.");
    }
    return { items: (row?.items ?? {}) as Record<string, number>, eventId: row?.event_id ?? null };
  });

export const saveShopCart = createServerFn({ method: "POST" })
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
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const empty = Object.keys(data.items).length === 0;
    const { error } = empty
      ? await supabaseAdmin.from("shop_carts").delete().eq("team_member_id", data.teamMemberId)
      : await supabaseAdmin.from("shop_carts").upsert({
          team_member_id: data.teamMemberId,
          client_id: data.clientId,
          event_id: data.eventId,
          items: data.items,
          updated_at: new Date().toISOString(),
        });
    if (error) {
      console.error("saving cart failed", error.message);
      throw new Error("Your cart could not be saved.");
    }
    return { ok: true };
  });
