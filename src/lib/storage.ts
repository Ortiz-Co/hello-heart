import { useQuery } from "@tanstack/react-query";
import { uploadPresigned } from "@vercel/blob/client";
import { signAdminFile, signAdminFiles } from "@/lib/admin.functions";

export const INVENTORY_BUCKET = "inventory-images";
export const DOCS_BUCKET = "event-documents";
export const INVOICES_BUCKET = "event-invoices";
export type Bucket = typeof INVENTORY_BUCKET | typeof DOCS_BUCKET | typeof INVOICES_BUCKET;

/** <bucket>/<company or event id>/<file>. */
export const FILE_PATH =
  /^(inventory-images|event-documents|event-invoices)\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\/([\w.-]{1,200})$/i;
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

/** Links for private files, fetched in one batch. */
export function useSignedUrls(bucket: Bucket, paths: (string | null | undefined)[]) {
  const list = Array.from(new Set(paths.filter((p): p is string => !!p))).sort();
  return useQuery({
    queryKey: ["signed-urls", bucket, list],
    enabled: list.length > 0,
    staleTime: 30 * 60_000,
    queryFn: () => signAdminFiles({ data: { bucket, paths: list } }),
  });
}

export function itemImageSrc(
  item: { image_url: string | null; image_path: string | null },
  signed: Record<string, string> | undefined,
): string | null {
  if (item.image_path && signed?.[item.image_path]) return signed[item.image_path] ?? null;
  return item.image_url;
}

/** Opens a document in a new tab. The tab opens during the click so browsers don't block it. */
export async function openDocument(path: string) {
  const tab = window.open("about:blank", "_blank");
  try {
    const url = await signAdminFile({ data: { bucket: DOCS_BUCKET, path } });
    if (!tab) return window.location.assign(url);
    tab.opener = null;
    tab.location.replace(url);
  } catch (error) {
    tab?.close();
    throw error;
  }
}

export function safeFileName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-80);
}

/** Sends a file straight from the browser to private storage. `shop` lets a customer's browser upload. */
export async function uploadFile(
  bucket: Bucket,
  path: string,
  file: Blob,
  contentType?: string,
  shop?: { clientId: string; pass?: string | undefined },
) {
  await uploadPresigned(`${bucket}/${path}`, file, {
    access: "private",
    handleUploadUrl: "/api/files/upload",
    ...(contentType ? { contentType } : {}),
    ...(shop ? { clientPayload: JSON.stringify(shop) } : {}),
  });
}
