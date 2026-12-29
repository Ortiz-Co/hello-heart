// Private files (product photos, event documents, invoices). Every link is signed and expires.
import { createHmac, timingSafeEqual } from "node:crypto";
import { del, head } from "@vercel/blob";
import { siteSecret } from "./secret.server";
import type { Bucket } from "./storage";

const SIX_HOURS = 6 * 60 * 60;

function sign(path: string, expires: number, download: string) {
  return createHmac("sha256", siteSecret("files"))
    .update(`${path}\n${expires}\n${download}`)
    .digest("base64url");
}

/**
 * A link that opens one file. Only make one after checking the person may see the file.
 * The expiry moves in steps, so the same photo keeps the same address and stays cached.
 */
export function signFile(bucket: Bucket, path: string, download = "", now = Date.now()): string {
  const expires = (Math.floor(now / 1000 / SIX_HOURS) + 2) * SIX_HOURS;
  const full = `${bucket}/${path}`;
  const query = new URLSearchParams({ e: String(expires), s: sign(full, expires, download) });
  if (download) query.set("d", download);
  return `/api/files/${full.split("/").map(encodeURIComponent).join("/")}?${query}`;
}

export function signFiles(bucket: Bucket, paths: string[]): Record<string, string> {
  return Object.fromEntries(paths.filter(Boolean).map((path) => [path, signFile(bucket, path)]));
}

export function linkIsValid(path: string, query: URLSearchParams, now = Date.now()): boolean {
  const expires = Number(query.get("e"));
  if (!Number.isInteger(expires) || expires * 1000 < now) return false;
  const expected = Buffer.from(sign(path, expires, query.get("d") ?? ""));
  const given = Buffer.from(query.get("s") ?? "");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Uploads go straight to storage, so check the file really arrived before saving its row. */
export async function assertUploaded(bucket: Bucket, path: string) {
  try {
    await head(`${bucket}/${path}`);
  } catch {
    throw new Error("The file didn't finish uploading. Please try again.");
  }
}

/** Removes files that nothing points to any more. A leftover file is harmless, so this never fails. */
export async function removeFiles(bucket: Bucket, paths: string[]) {
  const list = paths.filter(Boolean).map((path) => `${bucket}/${path}`);
  if (!list.length) return;
  try {
    await del(list);
  } catch (error) {
    console.error("Could not remove files", error instanceof Error ? error.message : error);
  }
}
