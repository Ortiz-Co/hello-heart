// Browser-side import of a client's inventory spreadsheet: reads the .xlsx (photos included),
// uploads resized photos to the private inventory bucket and writes the client's products (shared by all its events).
import { importInventory, listInventory } from "@/lib/admin.functions";
import { INVENTORY_BUCKET, uploadFile } from "@/lib/storage";
import {
  isSensitiveNote,
  parseInventorySheet,
  planInventoryImport,
  type ImportPlan,
  type SheetItem,
  type SheetTab,
} from "@/lib/inventory-sheet";

type Media = { data: Uint8Array; ext: string };

export type PreparedImport = {
  plan: ImportPlan;
  total: number;
  photos: number;
  skippedTabs: string[];
  media: Map<number, Media>;
};

function toBytes(buf: unknown): Uint8Array | null {
  if (buf instanceof Uint8Array) return buf;
  if (buf instanceof ArrayBuffer) return new Uint8Array(buf);
  if (ArrayBuffer.isView(buf)) return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  return null;
}

/** Reads the workbook and works out what will change in this client's inventory. */
export async function prepareInventoryImport(file: File, clientId: string): Promise<PreparedImport> {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const media = new Map<number, Media>();
  const tabs: SheetTab[] = wb.worksheets.map((ws) => {
    const rows: unknown[][] = [];
    ws.eachRow({ includeEmpty: true }, (row, n) => {
      rows[n - 1] = Array.isArray(row.values) ? (row.values as unknown[]).slice(1) : [];
    });
    for (let i = 0; i < rows.length; i++) rows[i] ??= [];
    const images = ws.getImages().map((im) => {
      const id = Number(im.imageId);
      if (!media.has(id)) {
        const img = wb.getImage(id);
        const data = toBytes(img?.buffer);
        if (img && data) media.set(id, { data, ext: String(img.extension ?? "png") });
      }
      return { row: Math.round(im.range.tl.row) + 1, media: id };
    });
    return { name: ws.name, rows, images };
  });
  const { items, skippedTabs } = parseInventorySheet(tabs);
  if (items.length === 0) throw new Error("No products found. The sheet needs an “Item Name” column.");

  // Products already hidden stay hidden unless the sheet lists them again.
  const existing = await listInventory({ data: { clientId } });
  const plan = planInventoryImport(existing, items);
  const hidden = new Set(existing.filter((e) => !e.active).map((e) => e.id));
  plan.remove = plan.remove.filter((id) => !hidden.has(id));
  return {
    plan,
    total: items.length,
    photos: items.filter((i) => i.media !== null && media.has(i.media)).length,
    skippedTabs,
    media,
  };
}

async function shrinkPhoto(m: Media): Promise<Blob | null> {
  try {
    const type = m.ext === "jpg" ? "image/jpeg" : `image/${m.ext}`;
    const bytes = new Uint8Array(m.data.byteLength);
    bytes.set(m.data);
    const bmp = await createImageBitmap(new Blob([bytes], { type }));
    const scale = Math.min(1, 800 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bmp.width * scale));
    canvas.height = Math.max(1, Math.round(bmp.height * scale));
    canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.82));
  } catch {
    return null;
  }
}

async function inBatches<T>(list: T[], size: number, fn: (t: T) => Promise<void>) {
  for (let i = 0; i < list.length; i += size) await Promise.all(list.slice(i, i + size).map(fn));
}

/** Uploads the new photos, then saves the whole sheet at once; products missing from the sheet are hidden. */
export async function applyInventoryImport(
  prepared: PreparedImport,
  ids: { clientId: string },
  onProgress: (text: string) => void,
): Promise<void> {
  const { plan, media } = prepared;
  const rows: { id: string | null; item: SheetItem }[] = [
    ...plan.create.map((item) => ({ id: null, item })),
    ...plan.update,
  ];

  const photoPaths = new Map<SheetItem, string>();
  const withPhoto = rows.filter((r) => r.item.media !== null && media.has(r.item.media));
  let done = 0;
  await inBatches(withPhoto, 4, async ({ item }) => {
    const blob = await shrinkPhoto(media.get(item.media!)!);
    if (blob) {
      const path = `${ids.clientId}/${crypto.randomUUID()}.webp`;
      await uploadFile(INVENTORY_BUCKET, path, blob, "image/webp");
      photoPaths.set(item, path);
    }
    done++;
    onProgress(`Uploading photos ${done} of ${withPhoto.length}…`);
  });

  onProgress("Saving products…");
  await importInventory({
    data: {
      clientId: ids.clientId,
      hide: plan.remove,
      rows: rows.map(({ id, item }) => {
        const sensitive = !!item.notes && isSensitiveNote(item.notes);
        return {
          id,
          category: item.category,
          subcategory: item.subcategory,
          name: item.name,
          quantity: item.quantity,
          sort_order: item.sortOrder,
          description: sensitive ? null : item.notes,
          image_path: photoPaths.get(item) ?? null,
          notes: sensitive ? item.notes : null,
        };
      }),
    },
  });
}
