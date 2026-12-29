import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/** Publishable-key client for the public shop; the database functions decide what is visible. */
export function shopClient() {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("The shop is not configured.");
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

/**
 * Signs private file paths in one batch; missing or failed paths map to nothing.
 * Storage has no public read rule, so this signs with the server-only admin client.
 * Only pass paths returned by the shop_* database functions (active items, upcoming events).
 */
export async function signPaths(
  bucket: "inventory-images" | "event-documents",
  paths: string[],
): Promise<Record<string, string>> {
  const list = Array.from(new Set(paths.filter(Boolean)));
  if (list.length === 0) return {};
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.storage.from(bucket).createSignedUrls(list, 60 * 60 * 6);
  if (error || !data) {
    console.error("shop: signing files failed", bucket, error?.message);
    return {};
  }
  const out: Record<string, string> = {};
  for (const row of data) {
    if (row.path && row.signedUrl) out[row.path] = row.signedUrl;
  }
  return out;
}
