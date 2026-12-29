import { useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { addInvoice, listInvoices, removeInvoice, signInvoice } from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";
import { EmptyState } from "./page-header";
import { errorMessage, fmtDate } from "@/lib/format";
import { eventDocumentType } from "@/lib/event-document";
import { INVOICES_BUCKET, safeFileName, uploadFile } from "@/lib/storage";

export function EventInvoices({ eventId }: { eventId: string }) {
  const input = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();
  const key = ["admin", "event-invoices", eventId];
  const { data: invoices = [], isPending, error } = useQuery({
    queryKey: key,
    queryFn: () => listInvoices({ data: { eventId } }),
  });
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const type = eventDocumentType(file.name, file.size);
      const path = `${eventId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
      await uploadFile(INVOICES_BUCKET, path, file, type);
      await addInvoice({ data: { eventId, name: file.name, path } });
    },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: key }); toast.success("Invoice uploaded"); },
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => { if (input.current) input.current.value = ""; },
  });
  const download = useMutation({
    mutationFn: async (invoice: { id: string }) => {
      window.location.assign(await signInvoice({ data: { id: invoice.id } }));
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (invoice: { id: string }) => removeInvoice({ data: { id: invoice.id } }),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: key }); toast.success("Invoice removed"); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <section className="max-w-3xl">
      <div className="mb-5 grid gap-4 rounded-xl border border-dashed border-border bg-card p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div><h2 className="text-xl">Post-show invoices</h2><p className="mt-1 text-sm text-muted-foreground">Only admins can upload and download these files. They never appear in the shop. Documents up to 10 MB.</p></div>
        <input ref={input} type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.csv" aria-label="Invoice file" className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; if (file) upload.mutate(file); }} />
        <Button disabled={upload.isPending} onClick={() => input.current?.click()}><Upload />{upload.isPending ? "Uploading…" : "Upload invoice"}</Button>
      </div>
      {error ? <p role="alert">{errorMessage(error)}</p> : isPending ? <p>Loading invoices…</p> : invoices.length === 0 ? <EmptyState title="No invoices yet">Upload an invoice for this event and retrieve it here later.</EmptyState> : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {invoices.map((invoice) => <li key={invoice.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 p-4">
            <div className="min-w-0"><p className="truncate text-sm font-medium">{invoice.name}</p><p className="text-xs text-muted-foreground">{fmtDate(invoice.created_at)}</p></div>
            <Button variant="ghost" size="icon" disabled={download.isPending} aria-label={`Download invoice ${invoice.name}`} onClick={() => download.mutate(invoice)}><Download /></Button>
            <Button variant="ghost" size="icon" disabled={remove.isPending} aria-label={`Delete invoice ${invoice.name}`} onClick={() => { if (window.confirm(`Delete invoice ${invoice.name}?`)) remove.mutate(invoice); }}><Trash2 /></Button>
          </li>)}
        </ul>
      )}
    </section>
  );
}