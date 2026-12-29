import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { FileSpreadsheet, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { applyInventoryImport, prepareInventoryImport, type PreparedImport } from "@/lib/inventory-import";
import { errorMessage } from "@/lib/format";

/** Upload box for a client's one inventory sheet, used by every event. */
export function InventorySheetImport({ clientId }: { clientId: string }) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [prepared, setPrepared] = useState<{ file: string; data: PreparedImport } | null>(null);
  const [progress, setProgress] = useState<string | null>(null);

  async function pick(files: FileList | null) {
    const file = files?.[0];
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    setReading(true);
    try {
      setPrepared({ file: file.name, data: await prepareInventoryImport(file, clientId) });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setReading(false);
    }
  }

  async function runImport() {
    if (!prepared) return;
    setProgress("Starting…");
    try {
      await applyInventoryImport(prepared.data, { clientId }, setProgress);
      toast.success(`Imported ${prepared.data.total} products`);
      setPrepared(null);
    } catch (e) {
      // Some writes may have gone through: drop the old preview so a retry starts from the current inventory.
      setPrepared(null);
      toast.error(`${errorMessage(e)} Please upload the sheet again.`);
    } finally {
      setProgress(null);
      qc.invalidateQueries({ queryKey: ["admin"] });
      qc.invalidateQueries({ queryKey: ["client-items", clientId] });
      qc.invalidateQueries({ queryKey: ["signed-urls"] });
    }
  }

  const plan = prepared?.data.plan;

  return (
    <>
      <div className="mb-6 grid gap-4 rounded-xl border border-dashed border-border bg-card p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
          <span className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground">
            <FileSpreadsheet className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="font-medium">Inventory sheet</p>
            <p className="text-sm text-muted-foreground">
              One Excel sheet (.xlsx) for all events: one tab per category with Photo, Subcategory, Item Name, Quantity and Notes columns.
              Uploading again updates the list.
            </p>
          </div>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          id="inventory-sheet"
          aria-label="Inventory sheet file"
          onChange={(e) => pick(e.target.files)}
        />
        <Button onClick={() => fileRef.current?.click()} disabled={reading || !!progress || !clientId} className="shrink-0">
          <Upload /> {reading ? "Reading sheet…" : "Upload inventory sheet"}
        </Button>
      </div>

      <Dialog open={!!prepared} onOpenChange={(open) => !open && !progress && setPrepared(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Import {prepared?.file}</DialogTitle>
            <DialogDescription>
              {prepared?.data.total} products and {prepared?.data.photos} photos found.
            </DialogDescription>
          </DialogHeader>
          {plan && prepared ? (
            <ul className="grid gap-1.5 text-sm">
              <li><strong>{plan.create.length}</strong> new products will be added</li>
              <li><strong>{plan.update.length}</strong> existing products will be updated</li>
              {plan.remove.length > 0 ? (
                <li><strong>{plan.remove.length}</strong> products not on the sheet will be hidden</li>
              ) : null}
              {prepared.data.skippedTabs.length > 0 ? (
                <li className="text-muted-foreground">Skipped tabs with no “Item Name” column: {prepared.data.skippedTabs.join(", ")}</li>
              ) : null}
            </ul>
          ) : null}
          {progress ? <p role="status" className="text-sm text-muted-foreground">{progress}</p> : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPrepared(null)} disabled={!!progress}>Cancel</Button>
            <Button onClick={runImport} disabled={!!progress}>{progress ? "Importing…" : "Import"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
