import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/app/page-header";
import { errorMessage } from "@/lib/format";
import { copyPhotos, copyPrivatePhotos, getImportStatus, importBackup, listMissingPhotos } from "@/lib/import.functions";

// Not in the menu: it's only for the move from Lovable, and closes once the site is live.
export const Route = createFileRoute("/_authenticated/admin/import")({
  head: () => ({ meta: [{ title: "Import — Admin" }] }),
  beforeLoad: async ({ context }) => {
    if (!context.me.isFullAdmin || !(await getImportStatus()).on) throw redirect({ to: "/admin" });
  },
  component: ImportPage,
});

const LABELS: Record<string, string> = {
  clients: "Companies",
  client_shop_codes: "Shop codes",
  team_members: "Team members",
  billing_codes: "Billing codes",
  events: "Events",
  event_documents: "Event documents",
  event_invoices: "Invoices",
  inventory_items: "Inventory items",
  inventory_internal_notes: "Staff notes on items",
  orders: "Orders",
  order_items: "Order lines",
  order_ai_summaries: "AI summaries",
  shop_carts: "Saved carts",
};

function ImportPage() {
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [links, setLinks] = useState("");
  const [busy, setBusy] = useState("");
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [report, setReport] = useState<string[]>([]);
  const [error, setError] = useState("");

  async function run(label: string, work: () => Promise<void>) {
    setBusy(label);
    setError("");
    setReport([]);
    try {
      await work();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy("");
      await qc.invalidateQueries();
    }
  }

  const copyAll = async () => {
    let before = Number.POSITIVE_INFINITY;
    for (;;) {
      const { left, problems } = await copyPhotos();
      setBusy(`Copying photos, ${left} products to go…`);
      if (left === 0 || left >= before) {
        const { total, missing } = await listMissingPhotos();
        setReport([
          left ? `${left} products still need their photo.` : "Every public photo is copied.",
          ...problems,
          missing.length ? `${missing.length} private photos still to copy:` : `All ${total} photo files are here.`,
          ...missing,
        ]);
        return;
      }
      before = left;
    }
  };

  return (
    <div className="grid max-w-2xl gap-6">
      <PageHeader
        title="Import from Lovable"
        description="Replaces the events, inventory, orders and settings here with what's in the export. People and their access stay."
      />
      <form
        className="grid gap-3 rounded-xl border border-border bg-card p-6 shadow-soft"
        onSubmit={(e) => {
          e.preventDefault();
          if (!file) return;
          void run("Importing…", async () => {
            const data = new FormData();
            data.set("file", file);
            setCounts((await importBackup({ data })).counts);
          });
        }}
      >
        <Label htmlFor="backup">Lovable's database export</Label>
        <Input id="backup" type="file" accept=".zip,.backup" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <Button type="submit" className="justify-self-start" disabled={!file || !!busy}>Import data</Button>
        {counts ? (
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
            {Object.entries(counts).map(([table, n]) => (
              <div key={table} className="flex justify-between border-b border-border py-1">
                <dt>{LABELS[table] ?? table}</dt>
                <dd className="font-medium">{n}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </form>
      <section className="grid gap-3 rounded-xl border border-border bg-card p-6 shadow-soft">
        <h2 className="font-display text-xl">Photos</h2>
        <Button className="justify-self-start" disabled={!!busy} onClick={() => void run("Copying photos…", copyAll)}>
          Copy photos
        </Button>
        <Label htmlFor="links" className="mt-3">Links to private photos, one per line</Label>
        <Textarea id="links" rows={3} value={links} onChange={(e) => setLinks(e.target.value)} />
        <Button
          variant="outline"
          className="justify-self-start"
          disabled={!!busy || !links.trim()}
          onClick={() =>
            void run("Copying private photos…", async () => {
              const result = await copyPrivatePhotos({ data: { links: links.split(/\s+/).filter(Boolean) } });
              setLinks("");
              setReport([`${result.copied} private photos copied.`, ...result.problems]);
            })
          }
        >
          Copy private photos
        </Button>
      </section>
      <div aria-live="polite" className="text-sm">
        {busy ? <p>{busy}</p> : null}
        {error ? <p className="font-medium text-destructive">{error}</p> : null}
        {report.map((line) => <p key={line} className="break-all">{line}</p>)}
      </div>
    </div>
  );
}
