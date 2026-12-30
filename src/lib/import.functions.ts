// The one-time move from Lovable. It only works while TEST_EMAIL_TO is set, so it can't replace live orders.
import { createServerFn } from "@tanstack/react-start";
import { head, put } from "@vercel/blob";
import { z } from "zod";
import { requireFullAdmin } from "@/lib/auth-middleware";
import { rows, tx, type Client } from "@/lib/db.server";
import { readLovableBackup, type BackupRow } from "@/lib/lovable-backup.server";

const OLD_SITE = "https://helloheart.ortizandco.com";
const OLD_FILES = "https://ldolzkxiieyocnwwlqzl.supabase.co/storage/v1/object/sign/inventory-images/";

export const importIsOn = () => Boolean(process.env["TEST_EMAIL_TO"]?.trim());

function assertOn() {
  if (!importIsOn()) throw new Error("Importing is off because this site is live.");
}

// Parents first: this is the order rows go in, and the reverse of the order old ones come out.
const TABLES = [
  "clients",
  "client_shop_codes",
  "team_members",
  "billing_codes",
  "events",
  "event_documents",
  "event_invoices",
  "inventory_items",
  "inventory_internal_notes",
  "orders",
  "order_items",
  "order_ai_summaries",
  "shop_carts",
];

async function insertAll(c: Client, table: string, source: BackupRow[]) {
  if (!source.length) return;
  const { rows: columns } = await c.query<{ name: string; type: string }>(
    `select column_name as name, data_type as type from information_schema.columns
      where table_schema = 'public' and table_name = $1`,
    [table],
  );
  const shared = columns.filter((column) => column.name in source[0]!);
  const json = new Set(shared.filter((column) => /^jsonb?$/.test(column.type)).map((column) => column.name));
  const names = shared.map((column) => `"${column.name}"`).join(", ");
  const data = source.map((r) =>
    Object.fromEntries(
      shared.map(({ name }) => {
        const value = r[name] ?? null;
        return [name, value !== null && json.has(name) ? JSON.parse(value) : value];
      }),
    ),
  );
  await c.query(
    `insert into ${table} (${names}) overriding system value
       select ${names} from json_populate_recordset(null::${table}, $1::json)`,
    [JSON.stringify(data)],
  );
}

/** Replaces everything except people and their access with what's in the export. All of it saves, or none. */
export async function loadBackup(c: Client, tables: Map<string, BackupRow[]>) {
  const missing = TABLES.filter((table) => !tables.has(table));
  if (missing.length || !tables.get("clients")?.length) {
    throw new Error("This export doesn't look like Hello Heart's. Nothing was changed.");
  }
  const access = (await c.query("select member_id, client_id from member_clients")).rows;
  for (const table of [...TABLES].reverse()) await c.query(`delete from ${table}`);
  for (const table of TABLES) await insertAll(c, table, tables.get(table)!);
  await c.query(
    `insert into member_clients (member_id, client_id)
       select a.member_id, a.client_id from json_populate_recordset(null::member_clients, $1::json) a
         join clients k on k.id = a.client_id`,
    [JSON.stringify(access)],
  );
  // The company logos are part of the site now.
  await c.query("update clients set logo_url = null where logo_url like '/__l5e/%'");
  const email = tables.get("admin_groups")?.find((g) => g["events_email"])?.["events_email"];
  if (email) await c.query("update site_settings set events_email = $1", [email]);
  // New orders carry on from the last number.
  await c.query(
    `select setval(pg_get_serial_sequence('public.orders', 'order_number'),
       greatest((select coalesce(max(order_number), 1000) from orders), 1000))`,
  );
  const counts: Record<string, number> = {};
  for (const table of TABLES) {
    counts[table] = (await c.query(`select count(*) as n from ${table}`)).rows[0].n;
    if (counts[table] !== tables.get(table)!.length) throw new Error("Some rows didn't copy. Nothing was changed.");
  }
  return counts;
}

export const getImportStatus = createServerFn({ method: "GET" })
  .middleware([requireFullAdmin])
  .handler(async () => ({ on: importIsOn() }));

export const importBackup = createServerFn({ method: "POST" })
  .middleware([requireFullAdmin])
  .inputValidator((d: unknown) => {
    const file = d instanceof FormData ? d.get("file") : null;
    if (!(file instanceof File)) throw new Error("Choose the export file first.");
    if (file.size > 4_400_000) throw new Error("That file is too large to be this export.");
    return { file };
  })
  .handler(async ({ data }) => {
    assertOn();
    const tables = readLovableBackup(Buffer.from(await data.file.arrayBuffer()));
    return { counts: await tx((c) => loadBackup(c, tables)) };
  });

const KINDS: Record<string, string> = { "image/webp": "webp", "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif" };

async function download(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000), redirect: "error" });
  const type = response.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
  if (!response.ok || !KINDS[type]) throw new Error(`The old site answered ${response.status} (${type || "no type"})`);
  return { type, body: Buffer.from(await response.arrayBuffer()) };
}

const exists = (path: string) => head(path).then(() => true, () => false);

/** Copies the next few public product photos from the old site. Call again until none are left. */
export const copyPhotos = createServerFn({ method: "POST" })
  .middleware([requireFullAdmin])
  .handler(async () => {
    assertOn();
    const next = await rows<{ client_id: string; image_url: string }>(
      `select distinct client_id, image_url from inventory_items
        where image_path is null and image_url like '/\\_\\_l5e/%' order by image_url, client_id limit 12`,
    );
    const problems: string[] = [];
    await Promise.all(
      next.map(async ({ client_id, image_url }) => {
        try {
          // The same photo always gets the same name, so importing twice doesn't store it twice.
          const id = /\/([0-9a-f-]{36})\//.exec(image_url)?.[1];
          if (!id) throw new Error("Unexpected photo address");
          const { type, body } = await download(OLD_SITE + image_url);
          const path = `${client_id}/${id}.${KINDS[type]}`;
          if (!(await exists(`inventory-images/${path}`))) {
            await put(`inventory-images/${path}`, body, { access: "private", contentType: type });
          }
          await rows(
            "update inventory_items set image_path = $3, image_url = null where client_id = $1 and image_url = $2",
            [client_id, image_url, path],
          );
        } catch (error) {
          problems.push(`${image_url.split("/").pop()}: ${error instanceof Error ? error.message : "failed"}`);
        }
      }),
    );
    const [left] = await rows<{ n: number }>(
      "select count(*) as n from inventory_items where image_path is null and image_url like '/\\_\\_l5e/%'",
    );
    return { left: left?.n ?? 0, problems };
  });

/** Uploaded photos whose file hasn't been copied yet. */
export const listMissingPhotos = createServerFn({ method: "GET" })
  .middleware([requireFullAdmin])
  .handler(async () => {
    const paths = await rows<{ image_path: string }>(
      "select distinct image_path from inventory_items where image_path is not null",
    );
    const missing: string[] = [];
    for (let i = 0; i < paths.length; i += 25) {
      await Promise.all(
        paths.slice(i, i + 25).map(async ({ image_path }) => {
          if (!(await exists(`inventory-images/${image_path}`))) missing.push(image_path);
        }),
      );
    }
    return { total: paths.length, missing: missing.sort() };
  });

/** Copies uploaded photos from the temporary links Lovable gives for its private files. */
export const copyPrivatePhotos = createServerFn({ method: "POST" })
  .middleware([requireFullAdmin])
  .inputValidator((d: unknown) => z.object({ links: z.array(z.url()).min(1).max(20) }).parse(d))
  .handler(async ({ data }) => {
    assertOn();
    const problems: string[] = [];
    let copied = 0;
    for (const link of data.links) {
      const path = link.startsWith(OLD_FILES) ? decodeURIComponent(new URL(link).pathname.split("/inventory-images/")[1] ?? "") : "";
      const [item] = path ? await rows("select id from inventory_items where image_path = $1 limit 1", [path]) : [];
      if (!item) {
        problems.push("A link isn't for one of these products.");
        continue;
      }
      try {
        const { type, body } = await download(link);
        await put(`inventory-images/${path}`, body, { access: "private", contentType: type, allowOverwrite: true });
        copied++;
      } catch (error) {
        problems.push(`${path.split("/").pop()}: ${error instanceof Error ? error.message : "failed"}`);
      }
    }
    return { copied, problems };
  });
