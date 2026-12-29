// Reads a client's inventory spreadsheet (already unpacked into plain rows) and plans the import.
// Layout follows the Hello Heart sheet: one tab per category, columns Photo, Subcategory, Item Name, Quantity, Notes.

export type SheetTab = {
  name: string;
  /** rows[0] is spreadsheet row 1. */
  rows: unknown[][];
  /** Pictures on the tab: the 1-based row their top edge sits in, and which picture it is. */
  images: { row: number; media: number }[];
};

export type SheetItem = {
  category: string;
  subcategory: string | null;
  name: string;
  quantity: number;
  notes: string | null;
  media: number | null;
  sortOrder: number;
};

const HEADERS = {
  category: ["category"],
  subcategory: ["subcategory", "sub category", "sub-category", "type"],
  name: ["item name", "item", "name", "product", "product name"],
  quantity: ["quantity", "qty", "count", "on hand"],
  notes: ["notes", "note", "description", "details"],
} as const;

type Field = keyof typeof HEADERS;

export function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (Array.isArray(o["richText"])) return (o["richText"] as { text?: string }[]).map((r) => r.text ?? "").join("").trim();
    if ("text" in o) return cellText(o["text"]);
    if ("result" in o) return cellText(o["result"]);
  }
  return "";
}

function toQuantity(v: unknown): number {
  const n = typeof v === "number" ? v : Number(cellText(v).replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function findHeader(rows: unknown[][]): { index: number; cols: Partial<Record<Field, number>> } | null {
  for (let r = 0; r < Math.min(rows.length, 10); r++) {
    const cells = (rows[r] ?? []).map((c) => cellText(c).toLowerCase());
    const cols: Partial<Record<Field, number>> = {};
    for (const field of Object.keys(HEADERS) as Field[]) {
      const at = cells.findIndex((c) => (HEADERS[field] as readonly string[]).includes(c));
      if (at >= 0) cols[field] = at;
    }
    if (cols.name !== undefined) return { index: r, cols };
  }
  return null;
}

/** Every product on every tab, with each photo matched to the product in its row, the row just below, or the nearest one above. */
export function parseInventorySheet(tabs: SheetTab[]): { items: SheetItem[]; skippedTabs: string[] } {
  const items: SheetItem[] = [];
  const skippedTabs: string[] = [];
  let order = 0;
  for (const tab of tabs) {
    const header = findHeader(tab.rows);
    if (!header) {
      if (tab.rows.some((r) => r.some((c) => cellText(c) !== ""))) skippedTabs.push(tab.name);
      continue;
    }
    const { cols } = header;
    const pick = (row: unknown[], f: Field) => (cols[f] === undefined ? undefined : row[cols[f]!]);
    const tabItems: (SheetItem & { row: number })[] = [];
    for (let r = header.index + 1; r < tab.rows.length; r++) {
      const row = tab.rows[r] ?? [];
      const name = cellText(pick(row, "name"));
      if (!name) continue;
      tabItems.push({
        category: cellText(pick(row, "category")) || tab.name.trim(),
        subcategory: cellText(pick(row, "subcategory")) || null,
        name,
        quantity: toQuantity(pick(row, "quantity")),
        notes: cellText(pick(row, "notes")) || null,
        media: null,
        sortOrder: order++,
        row: r + 1,
      });
    }
    for (const img of [...tab.images].sort((a, b) => a.row - b.row)) {
      // Photos often start a row above their product, so a product one row below still counts.
      const above = tabItems.filter((it) => it.row <= img.row + 1);
      const target = above[above.length - 1] ?? tabItems[0];
      if (target && target.media === null) target.media = img.media;
    }
    for (const { row: _row, ...it } of tabItems) items.push(it);
  }
  return { items, skippedTabs };
}

/** Notes that look like serial numbers, passcodes or logins stay admin-only. */
export function isSensitiveNote(note: string): boolean {
  return /\b(serial|s\/n|sn#|pass ?code|password|passwd|pin|login|username|user name|imei|mac address)\b/i.test(note);
}

export type ExistingItem = { id: string; category: string; name: string };

export type ImportPlan = {
  create: SheetItem[];
  update: { id: string; item: SheetItem }[];
  /** The client's products that are no longer on the sheet: hidden from ordering. */
  remove: string[];
};

const keyOf = (category: string, name: string) => `${category.trim().toLowerCase()}|${name.trim().toLowerCase()}`;

/** Matches sheet rows to the client's current products by category and name. */
export function planInventoryImport(existing: ExistingItem[], items: SheetItem[]): ImportPlan {
  const pool = new Map<string, string[]>();
  for (const e of existing) {
    const k = keyOf(e.category, e.name);
    pool.set(k, [...(pool.get(k) ?? []), e.id]);
  }
  const plan: ImportPlan = { create: [], update: [], remove: [] };
  const used = new Set<string>();
  for (const item of items) {
    const id = pool.get(keyOf(item.category, item.name))?.shift();
    if (id) {
      used.add(id);
      plan.update.push({ id, item });
    } else plan.create.push(item);
  }
  plan.remove = existing.filter((e) => !used.has(e.id)).map((e) => e.id);
  return plan;
}
