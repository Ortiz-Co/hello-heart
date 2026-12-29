import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const INVENTORY_BUCKET = "inventory-images";
export const DOCS_BUCKET = "event-documents";

/** Signed URLs for private files, fetched in one batch. */
export function useSignedUrls(bucket: string, paths: (string | null | undefined)[]) {
  const list = Array.from(new Set(paths.filter((p): p is string => !!p))).sort();
  return useQuery({
    queryKey: ["signed-urls", bucket, list],
    enabled: list.length > 0,
    staleTime: 30 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(bucket).createSignedUrls(list, 60 * 60);
      if (error) throw error;
      const map: Record<string, string> = {};
      for (const row of data) {
        if (row.path && row.signedUrl) map[row.path] = row.signedUrl;
      }
      return map;
    },
  });
}

export function itemImageSrc(
  item: { image_url: string | null; image_path: string | null },
  signed: Record<string, string> | undefined,
): string | null {
  if (item.image_path && signed?.[item.image_path]) return signed[item.image_path] ?? null;
  return item.image_url;
}

export async function openDocument(path: string) {
  const { data, error } = await supabase.storage.from(DOCS_BUCKET).createSignedUrl(path, 60 * 10);
  if (error) throw error;
  window.open(data.signedUrl, "_blank", "noopener");
}

export function safeFileName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-80);
}
