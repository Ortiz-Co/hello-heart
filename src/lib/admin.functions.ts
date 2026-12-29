// Everything the admin screens read and save. Each function checks the signed-in person's companies.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireFullAdmin, requireMember } from "@/lib/auth-middleware";
import { isDuplicate, row, rows, tx } from "@/lib/db.server";
import { assertUploaded, removeFiles, signFile, signFiles } from "@/lib/files.server";
import { orderEditSchema } from "@/lib/order-edit";
import { eventsEmailRecipients } from "@/lib/order-email";
import type { Member } from "@/lib/session.server";
import type { Bucket } from "@/lib/storage";
import type {
  BillingCode,
  Company,
  EventDocument,
  EventFile,
  EventRow,
  InventoryItem,
  OrderLine,
  OrderRow,
  TeamMember,
} from "@/lib/types";

const id = z.string().uuid();
const byId = (d: unknown) => z.object({ id }).parse(d);
const byClient = (d: unknown) => z.object({ clientId: id }).parse(d);
const byEvent = (d: unknown) => z.object({ eventId: id }).parse(d);
const text = (max: number) => z.string().trim().max(max).nullable();
const day = z.iso.date().nullable();
const ok = { ok: true as const };

function assertCompany(member: Member, clientId: string) {
  if (!member.clientIds.includes(clientId)) throw new Error("You don't have access to this company.");
}

/** Makes sure a change found something this person may change. */
function changed(count: number | null) {
  if (!count) throw new Error("That no longer exists, or you don't have access to it.");
  return ok;
}

async function change(sql: string, values: unknown[]) {
  return changed(await tx(async (c) => (await c.query(sql, values)).rowCount));
}

async function assertEvent(member: Member, eventId: string) {
  const event = await row("select client_id from events where id = $1", [eventId]);
  if (!event || !member.clientIds.includes(event.client_id)) throw new Error("This event is not available.");
}

// ---------- Companies ----------

export type CompanyListItem = Company & {
  team_members: { count: number }[];
  events: { count: number }[];
  inventory_items: { count: number }[];
};

export const listCompanies = createServerFn({ method: "GET" })
  .middleware([requireMember])
  .handler(async ({ context }) =>
    rows<CompanyListItem>(
      `select c.*,
         json_build_array(json_build_object('count', (select count(*) from team_members where client_id = c.id))) as team_members,
         json_build_array(json_build_object('count', (select count(*) from events where client_id = c.id))) as events,
         json_build_array(json_build_object('count', (select count(*) from inventory_items where client_id = c.id))) as inventory_items
       from clients c where c.id = any ($1) order by c.name`,
      [context.member.clientIds],
    ),
  );

export type AdminClient = Company & { team_members: TeamMember[]; billing_codes: BillingCode[] };

export const getCompany = createServerFn({ method: "GET" })
  .middleware([requireMember])
  .inputValidator(byId)
  .handler(async ({ data, context }) =>
    row<AdminClient>(
      `select c.*,
         (select coalesce(json_agg(t order by t.created_at), '[]') from team_members t where t.client_id = c.id) as team_members,
         (select coalesce(json_agg(b order by b.created_at), '[]') from billing_codes b where b.client_id = c.id) as billing_codes
       from clients c where c.id = $1 and c.id = any ($2)`,
      [data.id, context.member.clientIds],
    ),
  );

export const saveCompany = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) =>
    z
      .object({
        id,
        name: z.string().trim().min(1, "Enter a company name").max(200),
        contact_name: text(200),
        contact_email: text(320),
        contact_phone: text(100),
        billing_address: text(2000),
        confirmation_email: text(320),
        fedex_account: text(200),
        ups_account: text(200),
        notes: text(4000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) =>
    change(
      `update clients set name = $3, contact_name = $4, contact_email = $5, contact_phone = $6, billing_address = $7,
         confirmation_email = $8, fedex_account = $9, ups_account = $10, notes = $11, updated_at = now()
       where id = $1 and id = any ($2)`,
      [
        data.id, context.member.clientIds, data.name, data.contact_name, data.contact_email, data.contact_phone,
        data.billing_address, data.confirmation_email, data.fedex_account, data.ups_account, data.notes,
      ],
    ),
  );

export const getShopCode = createServerFn({ method: "GET" })
  .middleware([requireMember])
  .inputValidator(byClient)
  .handler(async ({ data, context }): Promise<string> => {
    assertCompany(context.member, data.clientId);
    return (await row("select code from client_shop_codes where client_id = $1", [data.clientId]))?.code ?? "";
  });

export const saveShopCode = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) => z.object({ clientId: id, code: z.string().regex(/^(\d{4})?$/) }).parse(d))
  .handler(async ({ data, context }) => {
    assertCompany(context.member, data.clientId);
    try {
      if (data.code === "") await rows("delete from client_shop_codes where client_id = $1", [data.clientId]);
      else
        await rows(
          `insert into client_shop_codes (client_id, code) values ($1, $2)
             on conflict (client_id) do update set code = excluded.code, updated_at = now()`,
          [data.clientId, data.code],
        );
    } catch (error) {
      // Shop codes are unique: the typed code is what picks the shop.
      throw isDuplicate(error) ? new Error("That code is already in use. Please choose a different one.") : error;
    }
    return ok;
  });

export const addBillingCode = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) =>
    z.object({ clientId: id, code: z.string().trim().min(1).max(200), description: text(500) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    assertCompany(context.member, data.clientId);
    await rows("insert into billing_codes (client_id, code, description) values ($1, $2, $3)", [
      data.clientId, data.code, data.description,
    ]);
    return ok;
  });

export const setBillingCodeActive = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) => z.object({ id, active: z.boolean() }).parse(d))
  .handler(async ({ data, context }) =>
    change("update billing_codes set active = $3 where id = $1 and client_id = any ($2)", [
      data.id, context.member.clientIds, data.active,
    ]),
  );

export const removeBillingCode = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator(byId)
  .handler(async ({ data, context }) =>
    change("delete from billing_codes where id = $1 and client_id = any ($2)", [data.id, context.member.clientIds]),
  );

// ---------- Team ----------

const last4 = z.string().regex(/^\d{4}$/, "Enter exactly 4 digits").nullable();
const memberFields = z.object({
  name: z.string().trim().min(1).max(200),
  email: text(320),
  title: text(200),
  credit_card_last4: last4,
});

export const addTeamMember = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) => memberFields.extend({ clientId: id }).parse(d))
  .handler(async ({ data, context }) => {
    assertCompany(context.member, data.clientId);
    await rows(
      "insert into team_members (client_id, name, email, title, credit_card_last4) values ($1, $2, $3, $4, $5)",
      [data.clientId, data.name, data.email, data.title, data.credit_card_last4],
    );
    return ok;
  });

export const saveTeamMember = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) => memberFields.extend({ id }).parse(d))
  .handler(async ({ data, context }) =>
    change(
      `update team_members set name = $3, email = $4, title = $5, credit_card_last4 = $6
        where id = $1 and client_id = any ($2)`,
      [data.id, context.member.clientIds, data.name, data.email, data.title, data.credit_card_last4],
    ),
  );

export const setTeamMemberCard = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) => z.object({ id, last4 }).parse(d))
  .handler(async ({ data, context }) =>
    change("update team_members set credit_card_last4 = $3 where id = $1 and client_id = any ($2)", [
      data.id, context.member.clientIds, data.last4,
    ]),
  );

export const setTeamMemberActive = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) => z.object({ id, active: z.boolean() }).parse(d))
  .handler(async ({ data, context }) =>
    change("update team_members set active = $3 where id = $1 and client_id = any ($2)", [
      data.id, context.member.clientIds, data.active,
    ]),
  );

export const removeTeamMember = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator(byId)
  .handler(async ({ data, context }) =>
    change("delete from team_members where id = $1 and client_id = any ($2)", [data.id, context.member.clientIds]),
  );

// ---------- Events ----------

export type EventListItem = EventRow & { client: { name: string } | null; orders: { count: number }[] };

export const listEvents = createServerFn({ method: "GET" })
  .middleware([requireMember])
  .inputValidator((d: unknown) => z.object({ clientId: id.optional() }).parse(d))
  .handler(async ({ data, context }) =>
    rows<EventListItem>(
      `select e.*, json_build_object('name', c.name) as client,
         json_build_array(json_build_object('count', (select count(*) from orders where event_id = e.id))) as orders
       from events e join clients c on c.id = e.client_id
       where not e.archived and e.client_id = any ($1) and ($2::uuid is null or e.client_id = $2)
       order by e.start_date`,
      [context.member.clientIds, data.clientId ?? null],
    ),
  );

export type AdminEvent = EventRow & { client: { id: string; name: string } | null; event_documents: EventDocument[] };

export const getEvent = createServerFn({ method: "GET" })
  .middleware([requireMember])
  .inputValidator(byId)
  .handler(async ({ data, context }) =>
    row<AdminEvent>(
      `select e.*, json_build_object('id', c.id, 'name', c.name) as client,
         (select coalesce(json_agg(d order by d.created_at), '[]') from event_documents d where d.event_id = e.id) as event_documents
       from events e join clients c on c.id = e.client_id where e.id = $1 and e.client_id = any ($2)`,
      [data.id, context.member.clientIds],
    ),
  );

const eventFields = z
  .object({
    name: z.string().trim().min(1, "Enter an event name").max(300),
    start_date: day,
    end_date: day,
    date_label: text(200),
    city: text(200),
    venue: text(300),
    booth: text(200),
    shipping_address: text(2000),
    shipping_deadline: day,
    delivery_date: day,
    warehouse_delivery_date: day,
    instructions: text(10000),
  })
  .refine((e) => e.start_date || e.date_label, { message: "Enter a start date, or wording such as TBD 2027." });
const EVENT_COLUMNS = [
  "name", "start_date", "end_date", "date_label", "city", "venue", "booth", "shipping_address",
  "shipping_deadline", "delivery_date", "warehouse_delivery_date", "instructions",
] as const;

export const createEvent = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) => z.object({ clientId: id, event: eventFields }).parse(d))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    assertCompany(context.member, data.clientId);
    const made = await row<{ id: string }>(
      `insert into events (client_id, ${EVENT_COLUMNS.join(", ")})
         values ($1, ${EVENT_COLUMNS.map((_, i) => `$${i + 2}`).join(", ")}) returning id`,
      [data.clientId, ...EVENT_COLUMNS.map((k) => data.event[k])],
    );
    return { id: made!.id };
  });

export const saveEvent = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) => z.object({ id, event: eventFields }).parse(d))
  .handler(async ({ data, context }) =>
    change(
      `update events set ${EVENT_COLUMNS.map((k, i) => `${k} = $${i + 3}`).join(", ")}
        where id = $1 and client_id = any ($2)`,
      [data.id, context.member.clientIds, ...EVENT_COLUMNS.map((k) => data.event[k])],
    ),
  );

export const archiveEvent = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator(byId)
  .handler(async ({ data, context }) =>
    change("update events set archived = true where id = $1 and client_id = any ($2)", [
      data.id, context.member.clientIds,
    ]),
  );

export const listEventDocuments = createServerFn({ method: "GET" })
  .middleware([requireMember])
  .inputValidator(byEvent)
  .handler(async ({ data, context }) => {
    await assertEvent(context.member, data.eventId);
    return rows<EventDocument>("select * from event_documents where event_id = $1 order by created_at", [data.eventId]);
  });

export const listInvoices = createServerFn({ method: "GET" })
  .middleware([requireMember])
  .inputValidator(byEvent)
  .handler(async ({ data, context }) => {
    await assertEvent(context.member, data.eventId);
    return rows<EventFile>("select * from event_invoices where event_id = $1 order by created_at desc", [data.eventId]);
  });

const newFile = z.object({ eventId: id, name: z.string().trim().min(1).max(300), path: z.string().max(300) });
const assertFolder = (path: string, folder: string) => {
  if (!path.startsWith(`${folder}/`) || path.split("/").length !== 2) throw new Error("That file isn't supported.");
};

export const addEventDocument = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) => newFile.extend({ kind: z.enum(["exhibitor_kit", "document"]) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertEvent(context.member, data.eventId);
    assertFolder(data.path, data.eventId);
    await assertUploaded("event-documents", data.path);
    await rows("insert into event_documents (event_id, name, kind, file_path) values ($1, $2, $3, $4)", [
      data.eventId, data.name, data.kind, data.path,
    ]);
    return ok;
  });

export const addInvoice = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) => newFile.parse(d))
  .handler(async ({ data, context }) => {
    await assertEvent(context.member, data.eventId);
    assertFolder(data.path, data.eventId);
    await assertUploaded("event-invoices", data.path);
    await rows("insert into event_invoices (event_id, name, file_path) values ($1, $2, $3)", [
      data.eventId, data.name, data.path,
    ]);
    return ok;
  });

const removeEventFile = (table: "event_documents" | "event_invoices", bucket: Bucket) =>
  async ({ data, context }: { data: { id: string }; context: { member: Member } }) => {
    const gone = await row(
      `delete from ${table} d using events e
        where d.id = $1 and e.id = d.event_id and e.client_id = any ($2) returning d.file_path`,
      [data.id, context.member.clientIds],
    );
    changed(gone ? 1 : 0);
    await removeFiles(bucket, [gone.file_path]);
    return ok;
  };

export const removeEventDocument = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator(byId)
  .handler(removeEventFile("event_documents", "event-documents"));

export const removeInvoice = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator(byId)
  .handler(removeEventFile("event_invoices", "event-invoices"));

export const signInvoice = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator(byId)
  .handler(async ({ data, context }): Promise<string> => {
    const invoice = await row(
      `select i.name, i.file_path from event_invoices i join events e on e.id = i.event_id
        where i.id = $1 and e.client_id = any ($2)`,
      [data.id, context.member.clientIds],
    );
    if (!invoice) throw new Error("That invoice no longer exists.");
    return signFile("event-invoices", invoice.file_path, invoice.name);
  });

// ---------- File links ----------

const bucket = z.enum(["inventory-images", "event-documents"]);

/** Keeps only the files whose folder (a company, or one of its events) this person may see. */
async function visiblePaths(member: Member, from: z.infer<typeof bucket>, paths: string[]) {
  if (from === "inventory-images") return paths.filter((p) => member.clientIds.includes(p.split("/")[0] ?? ""));
  const events = await rows<{ id: string }>("select id from events where client_id = any ($1)", [member.clientIds]);
  const mine = new Set(events.map((e) => e.id));
  return paths.filter((p) => mine.has(p.split("/")[0] ?? ""));
}

export const signAdminFiles = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) => z.object({ bucket, paths: z.array(z.string().max(300)).max(5000) }).parse(d))
  .handler(async ({ data, context }) =>
    signFiles(data.bucket, await visiblePaths(context.member, data.bucket, data.paths)),
  );

export const signAdminFile = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) => z.object({ bucket, path: z.string().max(300) }).parse(d))
  .handler(async ({ data, context }): Promise<string> => {
    const [path] = await visiblePaths(context.member, data.bucket, [data.path]);
    if (!path) throw new Error("That file no longer exists.");
    return signFile(data.bucket, path);
  });

// ---------- Inventory ----------

export type AdminItem = InventoryItem & { inventory_internal_notes: { notes: string } | null };

export const listInventory = createServerFn({ method: "GET" })
  .middleware([requireMember])
  .inputValidator(byClient)
  .handler(async ({ data, context }) => {
    assertCompany(context.member, data.clientId);
    return rows<AdminItem>(
      `select i.*, (select json_build_object('notes', n.notes) from inventory_internal_notes n where n.item_id = i.id)
              as inventory_internal_notes
         from inventory_items i where i.client_id = $1 order by i.category, i.sort_order`,
      [data.clientId],
    );
  });

const quantity = z.number().int().min(0).max(10_000_000);
const itemFields = z.object({
  name: z.string().trim().min(1).max(500),
  category: z.string().trim().min(1).max(200),
  subcategory: text(200),
  description: text(10000),
  quantity,
  image_path: z.string().max(300).nullable(),
  notes: z.string().trim().max(10000),
});

export const saveItem = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) => itemFields.extend({ clientId: id, id: id.nullable() }).parse(d))
  .handler(async ({ data, context }) => {
    assertCompany(context.member, data.clientId);
    if (data.image_path) assertFolder(data.image_path, data.clientId);
    const old = await tx(async (c) => {
      const values = [data.clientId, data.name, data.category, data.subcategory, data.description, data.quantity, data.image_path];
      let itemId = data.id;
      let oldPath: string | null = null;
      if (itemId) {
        const found = await c.query("select image_path from inventory_items where id = $1 and client_id = $2 for update", [
          itemId, data.clientId,
        ]);
        changed(found.rowCount);
        oldPath = found.rows[0].image_path;
        await c.query(
          `update inventory_items set name = $2, category = $3, subcategory = $4, description = $5, quantity = $6, image_path = $7
            where client_id = $1 and id = $8`,
          [...values, itemId],
        );
      } else {
        const made = await c.query(
          `insert into inventory_items (client_id, name, category, subcategory, description, quantity, image_path)
             values ($1, $2, $3, $4, $5, $6, $7) returning id`,
          values,
        );
        itemId = made.rows[0].id as string;
      }
      if (data.notes)
        await c.query(
          `insert into inventory_internal_notes (item_id, notes) values ($1, $2)
             on conflict (item_id) do update set notes = excluded.notes`,
          [itemId, data.notes],
        );
      else await c.query("delete from inventory_internal_notes where item_id = $1", [itemId]);
      return oldPath && oldPath !== data.image_path ? oldPath : null;
    });
    if (old) await removeFiles("inventory-images", [old]);
    return ok;
  });

export const setItemActive = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) => z.object({ id, active: z.boolean() }).parse(d))
  .handler(async ({ data, context }) =>
    change("update inventory_items set active = $3 where id = $1 and client_id = any ($2)", [
      data.id, context.member.clientIds, data.active,
    ]),
  );

export const removeItem = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator(byId)
  .handler(async ({ data, context }) => {
    const gone = await row("delete from inventory_items where id = $1 and client_id = any ($2) returning image_path", [
      data.id, context.member.clientIds,
    ]);
    changed(gone ? 1 : 0);
    if (gone.image_path) await removeFiles("inventory-images", [gone.image_path]);
    return ok;
  });

const sheetRow = z.object({
  /** null adds a new product. */
  id: id.nullable(),
  category: z.string().max(200),
  subcategory: z.string().max(200).nullable(),
  name: z.string().min(1).max(500),
  quantity,
  sort_order: z.number().int(),
  description: z.string().max(10000).nullable(),
  /** A new photo, or null to keep the current one. */
  image_path: z.string().max(300).nullable(),
  /** Staff-only notes from the sheet, or null when it has none. */
  notes: z.string().max(10000).nullable(),
});
export type SheetRow = z.infer<typeof sheetRow>;

/** Saves an uploaded inventory sheet in one go, so a problem halfway leaves the inventory as it was. */
export const importInventory = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) =>
    z.object({ clientId: id, rows: z.array(sheetRow).min(1).max(5000), hide: z.array(id).max(5000) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    assertCompany(context.member, data.clientId);
    for (const r of data.rows) if (r.image_path) assertFolder(r.image_path, data.clientId);
    const oldPaths = await tx(async (c) => {
      const old: string[] = [];
      for (const r of data.rows) {
        let itemId = r.id;
        const values = [data.clientId, r.category, r.subcategory, r.name, r.quantity, r.sort_order, r.description, r.image_path];
        if (itemId) {
          const found = await c.query("select image_path from inventory_items where id = $1 and client_id = $2 for update", [
            itemId, data.clientId,
          ]);
          changed(found.rowCount);
          if (r.image_path && found.rows[0].image_path) old.push(found.rows[0].image_path);
          await c.query(
            `update inventory_items set category = $2, subcategory = $3, name = $4, quantity = $5, sort_order = $6,
               description = $7, active = true, image_path = coalesce($8, image_path),
               image_url = case when $8::text is null then image_url end
             where client_id = $1 and id = $9`,
            [...values, itemId],
          );
        } else {
          const made = await c.query(
            `insert into inventory_items (client_id, category, subcategory, name, quantity, sort_order, description, image_path)
               values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
            values,
          );
          itemId = made.rows[0].id as string;
        }
        if (r.notes)
          await c.query(
            `insert into inventory_internal_notes (item_id, notes) values ($1, $2)
               on conflict (item_id) do update set notes = excluded.notes`,
            [itemId, r.notes],
          );
      }
      await c.query("update inventory_items set active = false where client_id = $1 and id = any ($2)", [
        data.clientId, data.hide,
      ]);
      return old;
    });
    await removeFiles("inventory-images", oldPaths);
    return ok;
  });

// ---------- Orders ----------

const status = z.enum(["submitted", "processing", "shipped", "delivered", "cancelled"]);

export type OrderListItem = OrderRow & {
  client: { name: string } | null;
  event: { name: string; start_date: string | null; end_date: string | null } | null;
  order_items: { quantity: number }[];
};

export const listOrders = createServerFn({ method: "GET" })
  .middleware([requireMember])
  .inputValidator((d: unknown) =>
    z.object({ client: id.optional(), event: id.optional(), status: status.optional() }).parse(d),
  )
  .handler(async ({ data, context }) =>
    rows<OrderListItem>(
      `select o.*, json_build_object('name', c.name) as client,
         json_build_object('name', e.name, 'start_date', e.start_date, 'end_date', e.end_date) as event,
         (select coalesce(json_agg(json_build_object('quantity', l.quantity)), '[]') from order_items l where l.order_id = o.id) as order_items
       from orders o join clients c on c.id = o.client_id join events e on e.id = o.event_id
       where o.client_id = any ($1) and ($2::uuid is null or o.client_id = $2) and ($3::uuid is null or o.event_id = $3)
         and ($4::text is null or o.status::text = $4)
       order by o.created_at desc limit 500`,
      [context.member.clientIds, data.client ?? null, data.event ?? null, data.status ?? null],
    ),
  );

export type AdminOrder = OrderRow & {
  client: { id: string; name: string } | null;
  event: EventRow | null;
  order_items: OrderLine[];
};

export const getOrder = createServerFn({ method: "GET" })
  .middleware([requireMember])
  .inputValidator(byId)
  .handler(async ({ data, context }) =>
    row<AdminOrder>(
      `select o.*, json_build_object('id', c.id, 'name', c.name) as client, to_json(e) as event,
         (select coalesce(json_agg(l), '[]') from order_items l where l.order_id = o.id) as order_items
       from orders o join clients c on c.id = o.client_id join events e on e.id = o.event_id
       where o.id = $1 and o.client_id = any ($2)`,
      [data.id, context.member.clientIds],
    ),
  );

export type EventOrder = Pick<OrderRow, "id" | "order_number" | "status" | "team_member_name" | "created_at"> & {
  order_items: Pick<OrderLine, "item_id" | "item_name" | "quantity">[];
};

export const listEventOrders = createServerFn({ method: "GET" })
  .middleware([requireMember])
  .inputValidator(byEvent)
  .handler(async ({ data, context }) =>
    rows<EventOrder>(
      `select o.id, o.order_number, o.status, o.team_member_name, o.created_at,
         (select coalesce(json_agg(json_build_object('item_id', l.item_id, 'item_name', l.item_name, 'quantity', l.quantity)), '[]')
            from order_items l where l.order_id = o.id) as order_items
       from orders o where o.event_id = $1 and o.client_id = any ($2) order by o.created_at desc`,
      [data.eventId, context.member.clientIds],
    ),
  );

export const setOrderStatus = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) => z.object({ id, status }).parse(d))
  .handler(async ({ data, context }) =>
    change("update orders set status = $3 where id = $1 and client_id = any ($2)", [
      data.id, context.member.clientIds, data.status,
    ]),
  );

export const setOrderTracking = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) => z.object({ id, revision: z.number().int(), tracking: z.string().trim().max(200) }).parse(d))
  .handler(async ({ data, context }) => {
    const saved = await row(
      "update orders set tracking_number = $4 where id = $1 and client_id = any ($2) and edit_revision = $3 returning id",
      [data.id, context.member.clientIds, data.revision, data.tracking || null],
    );
    if (!saved) throw new Error("This order changed. Cancel and reopen tracking before saving.");
    return ok;
  });

export const editOrder = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((d: unknown) => orderEditSchema.extend({ id, revision: z.number().int() }).parse(d))
  .handler(async ({ data, context }) => {
    await rows("select admin_edit_order($1, $2, $3, $4, $5)", [
      context.member.clientIds, data.id, data.revision, JSON.stringify(data.details), JSON.stringify(data.lines),
    ]);
    return ok;
  });

// ---------- Settings ----------

export const getSettings = createServerFn({ method: "GET" })
  .middleware([requireFullAdmin])
  .handler(async () => (await row<{ events_email: string | null }>("select events_email from site_settings"))!);

export const saveEventsEmail = createServerFn({ method: "POST" })
  .middleware([requireFullAdmin])
  .inputValidator((d: unknown) => z.object({ email: z.string().max(2000) }).parse(d))
  .handler(async ({ data }) =>
    change("update site_settings set events_email = $1", [eventsEmailRecipients(data.email).join(", ") || null]),
  );
