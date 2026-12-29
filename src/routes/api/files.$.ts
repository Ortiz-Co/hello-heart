// Private files. A link works only when this site signed it, and only until it expires.
import { createFileRoute } from "@tanstack/react-router";
import { get, issueSignedToken } from "@vercel/blob";
import { handleUploadPresigned, type HandleUploadPresignedBody } from "@vercel/blob/client";
import { row } from "@/lib/db.server";
import { EVENT_DOCUMENT_MAX_BYTES } from "@/lib/event-document";
import { linkIsValid } from "@/lib/files.server";
import { currentMember } from "@/lib/session.server";
import { shopIsOpen } from "@/lib/shop.server";
import { FILE_PATH, MAX_FILE_BYTES } from "@/lib/storage";

const reply = (status: number, body: unknown) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

// Shown in the browser. Anything else downloads, so a file can never run as a page on this site.
const INLINE = /^(image\/(png|jpeg|gif|webp|bmp|avif)|application\/pdf)$/;

async function download(request: Request, path: string) {
  const query = new URL(request.url).searchParams;
  if (!FILE_PATH.test(path) || !linkIsValid(path, query)) {
    return reply(404, { error: "This link has expired. Go back and open the file again." });
  }
  const file = await get(path, { access: "private" });
  if (!file?.stream) return reply(404, { error: "File not found." });
  const type = file.blob.contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  const asName = query.get("d");
  const inline = INLINE.test(type) && !asName;
  const name = asName || path.split("/").pop() || "file";
  return new Response(file.stream, {
    headers: {
      "content-type": inline ? type : "application/octet-stream",
      "content-disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(name)}`,
      "cache-control": "private, max-age=21600",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
    },
  });
}

/** Staff may add files for their own companies. Customers may only add documents to their own events. */
async function mayUpload(request: Request, pathname: string, payload: string | null) {
  const [, bucket, folder] = FILE_PATH.exec(pathname) ?? [];
  if (!bucket || !folder) return false;
  const clientId =
    bucket === "inventory-images"
      ? folder
      : (await row("select client_id from events where id = $1", [folder]))?.client_id;
  if (!clientId) return false;
  const member = await currentMember(request);
  if (member?.clientIds.includes(clientId)) return true;
  if (bucket !== "event-documents" || !payload) return false;
  const shop = JSON.parse(payload) as { clientId?: unknown; pass?: unknown };
  if (shop.clientId !== clientId) return false;
  return shopIsOpen(clientId, typeof shop.pass === "string" ? shop.pass : undefined);
}

async function startUpload(request: Request) {
  const from = request.headers.get("origin");
  if (!from || new URL(from).host !== request.headers.get("host")) {
    return reply(403, { error: "Not allowed." });
  }
  const body = (await request.json()) as HandleUploadPresignedBody;
  if (body.type !== "blob.generate-presigned-url") return reply(400, { error: "Not supported." });
  const result = await handleUploadPresigned({
    request,
    body,
    // Only used to check completion messages, which this site doesn't ask for.
    webhookPublicKey: process.env["BLOB_WEBHOOK_PUBLIC_KEY"] || "unused",
    getSignedToken: async (pathname, payload) => {
      if (!(await mayUpload(request, pathname, payload))) throw new Error("Not allowed.");
      const limits = {
        validUntil: Date.now() + 10 * 60_000,
        maximumSizeInBytes: payload ? EVENT_DOCUMENT_MAX_BYTES : MAX_FILE_BYTES,
      };
      const token = await issueSignedToken({ pathname, operations: ["put"], ...limits });
      return { token, urlOptions: { ...limits, allowOverwrite: false, addRandomSuffix: false } };
    },
  });
  return reply(200, result);
}

export const Route = createFileRoute("/api/files/$")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        try {
          return await download(request, params._splat ?? "");
        } catch (error) {
          console.error("Download failed", error);
          return reply(500, { error: "That file couldn't be opened." });
        }
      },
      POST: async ({ request, params }) => {
        if (params._splat !== "upload") return reply(404, { error: "Not found." });
        try {
          return await startUpload(request);
        } catch (error) {
          console.error("Upload failed to start", error);
          return reply(400, { error: "That file couldn't be uploaded." });
        }
      },
    },
  },
});
