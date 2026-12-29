import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { uploadShopEventDocument } from "@/lib/shop.functions";
import { EVENT_DOCUMENT_ACCEPT, eventDocumentType } from "@/lib/event-document";
import { readShopPass } from "@/lib/shop-pass";
import { errorMessage } from "@/lib/format";

export function ShopDocumentUpload({ clientId, eventId }: { clientId: string; eventId: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const upload = useServerFn(uploadShopEventDocument);
  const qc = useQueryClient();
  async function save(file: File | undefined) {
    if (!file || uploading) return;
    setUploading(true);
    try {
      eventDocumentType(file.name, file.size);
      const data = new FormData();
      data.set("clientId", clientId); data.set("eventId", eventId); data.set("file", file);
      const pass = readShopPass(clientId);
      if (pass) data.set("pass", pass);
      await upload({ data });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["shop", "event", eventId] }),
        qc.invalidateQueries({ queryKey: ["admin", "event", eventId] }),
      ]);
      toast.success("Document saved to event");
    } catch (error) { toast.error(errorMessage(error)); }
    finally { setUploading(false); if (input.current) input.current.value = ""; }
  }
  return (
    <div className="sm:col-span-2">
      <input ref={input} type="file" className="sr-only" aria-label="Upload event document" accept={EVENT_DOCUMENT_ACCEPT} disabled={uploading} onChange={(e) => void save(e.target.files?.[0])} />
      <Button type="button" disabled={uploading} onClick={() => input.current?.click()}>
        {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
        {uploading ? "Uploading…" : "Add Show Exhibitor Kit"}
      </Button>
    </div>
  );
}