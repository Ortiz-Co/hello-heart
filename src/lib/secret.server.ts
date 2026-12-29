import { createHash } from "node:crypto";

/** A separate key for each use, made from the site's one secret. Changing it ends shop unlocks and file links. */
export function siteSecret(use: string): string {
  const secret = process.env["SESSION_SECRET"] || process.env["ENTRA_CLIENT_SECRET"];
  if (!secret) throw new Error("The site is not configured.");
  return createHash("sha256").update(`hello-heart:${use}:${secret}`).digest("hex");
}
