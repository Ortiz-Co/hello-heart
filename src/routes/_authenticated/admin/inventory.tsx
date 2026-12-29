import { useAdminCompany } from "@/hooks/use-admin-company";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState, type FormEvent } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, PageHeader } from "@/components/app/page-header";
import { ItemImage } from "@/components/app/item-image";
import { InventorySheetImport } from "@/components/app/inventory-sheet-import";
import { adminClientsQuery, adminInventoryQuery, useAdminMutation } from "@/lib/admin-queries";
import { errorMessage } from "@/lib/format";
import { INVENTORY_BUCKET, itemImageSrc, safeFileName, useSignedUrls } from "@/lib/storage";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin/inventory")({
  validateSearch: (s: Record<string, unknown>): { client?: string } => {
    const c = s["client"];
    return typeof c === "string" ? { client: c } : {};
  },
  head: () => ({
    meta: [
      { title: "Inventory \u2014 Admin" },
      { name: "description", content: "Manage products shared by every event, available quantities and internal inventory notes." },
      { property: "og:title", content: "Inventory \u2014 Admin" },
      { property: "og:description", content: "Manage products shared by every event, available quantities and internal inventory notes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(adminClientsQuery()).then(() => undefined),
  component: Inventory,
});

type Item = NonNullable<Awaited<ReturnType<NonNullable<ReturnType<typeof adminInventoryQuery>["queryFn"]>>>>[number];

function Inventory() {
  const company = useAdminCompany();
  const { data: clients } = useSuspenseQuery(adminClientsQuery());
  const clientId = company?.id ?? "";
  const { data: items = [], isLoading } = useQuery({ ...adminInventoryQuery(clientId), enabled: !!clientId });
  const { data: signed } = useSignedUrls(INVENTORY_BUCKET, items.map((i) => i.image_path));
  const [category, setCategory] = useState("All");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Item | "new" | null>(null);

  const categories = useMemo(() => ["All", ...Array.from(new Set(items.map((i) => i.category)))], [items]);
  const list = items.filter(
    (i) =>
      (category === "All" || i.category === category) &&
      `${i.name} ${i.subcategory ?? ""}`.toLowerCase().includes(q.toLowerCase()),
  );

  const toggle = useAdminMutation((v: { id: string; active: boolean }) =>
    supabase.from("inventory_items").update({ active: v.active }).eq("id", v.id),
    { extraKeys: [["client-items", clientId]] },
  );

  if (clients.length === 0) return <EmptyState title="Add a client first" />;

  return (
    <div>
      <PageHeader
        title="Inventory"
        description="Each client's one inventory, offered at every event. Quantities shown in the shop are the on-hand numbers here."
        actions={
          <>
            <Button onClick={() => setEditing("new")}>
              <Plus /> Add item
            </Button>
          </>
        }
      />
      <InventorySheetImport clientId={clientId} />
      <div className="mb-5 grid gap-3 lg:grid-cols-[minmax(0,1fr)_260px] lg:items-center">
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              aria-pressed={category === c}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-sm font-medium",
                category === c ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {c}
              {c !== "All" ? <span className="ml-1 opacity-60">{items.filter((i) => i.category === c).length}</span> : null}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input aria-label="Search inventory" placeholder="Search inventory" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : list.length === 0 ? (
        <EmptyState title="No items here yet" />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-soft">
          <table className="w-full min-w-[780px] text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="w-16 px-4 py-3" />
                <th className="px-4 py-3 font-semibold">Item</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 text-right font-semibold">On hand</th>
                <th className="px-4 py-3 font-semibold">Visible</th>
                <th className="w-12 px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {list.map((i) => (
                <tr key={i.id} className={cn("border-t border-border", !i.active && "opacity-55")}>
                  <td className="px-4 py-2">
                    <ItemImage src={itemImageSrc(i, signed)} alt="" className="size-12 rounded border border-border" />
                  </td>
                  <td className="max-w-[340px] px-4 py-2">
                    <p className="truncate font-medium text-foreground">{i.name}</p>
                    {i.description ? <p className="truncate text-xs text-muted-foreground">{i.description}</p> : null}
                    {i.inventory_internal_notes?.notes ? (
                      <p className="truncate text-xs text-warning-foreground">Internal: {i.inventory_internal_notes.notes}</p>
                    ) : null}
                  </td>
                  <td className="px-4 py-2 text-muted-foreground">
                    {i.category}
                    {i.subcategory ? ` · ${i.subcategory}` : ""}
                  </td>
                  <td className={cn("px-4 py-2 text-right font-semibold tabular-nums", i.quantity <= 0 && "text-destructive")}>
                    {i.quantity <= 0 ? "0 · Out of stock" : i.quantity}
                  </td>
                  <td className="px-4 py-2">
                    <Switch checked={i.active} onCheckedChange={(v) => toggle.mutate({ id: i.id, active: v })} aria-label={`${i.name} visible to client`} />
                  </td>
                  <td className="px-4 py-2">
                    <Button variant="ghost" size="icon" aria-label={`Edit ${i.name}`} onClick={() => setEditing(i)}>
                      <Pencil />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Add item" : "Edit item"}</DialogTitle>
          </DialogHeader>
          {editing !== null ? (
            <ItemForm
              key={editing === "new" ? "new" : editing.id}
              clientId={clientId}
              item={editing === "new" ? null : editing}
              categories={categories.filter((c) => c !== "All")}
              signed={signed}
              onDone={() => setEditing(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ItemForm({
  clientId,
  item,
  categories,
  signed,
  onDone,
}: {
  clientId: string;
  item: Item | null;
  categories: string[];
  signed: Record<string, string> | undefined;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const [v, setV] = useState({
    name: item?.name ?? "",
    category: item?.category ?? categories[0] ?? "",
    subcategory: item?.subcategory ?? "",
    description: item?.description ?? "",
    quantity: String(item?.quantity ?? 0),
    notes: item?.inventory_internal_notes?.notes ?? "",
  });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const preview = file ? URL.createObjectURL(file) : item ? itemImageSrc(item, signed) : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      let image_path = item?.image_path ?? null;
      if (file) {
        image_path = `${clientId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
        const up = await supabase.storage.from(INVENTORY_BUCKET).upload(image_path, file, { contentType: file.type });
        if (up.error) throw up.error;
      }
      const row = {
        name: v.name.trim(),
        category: v.category.trim(),
        subcategory: v.subcategory.trim() || null,
        description: v.description.trim() || null,
        quantity: Math.max(0, Math.floor(Number(v.quantity) || 0)),
        image_path,
      };
      let id = item?.id;
      if (item) {
        const r = await supabase.from("inventory_items").update(row).eq("id", item.id);
        if (r.error) throw r.error;
      } else {
        const r = await supabase.from("inventory_items").insert({ ...row, client_id: clientId }).select("id").single();
        if (r.error) throw r.error;
        id = r.data.id;
      }
      if (id) {
        const n = v.notes.trim();
        const r = n
          ? await supabase.from("inventory_internal_notes").upsert({ item_id: id, notes: n })
          : await supabase.from("inventory_internal_notes").delete().eq("item_id", id);
        if (r.error) throw r.error;
      }
      await qc.invalidateQueries({ queryKey: ["admin"] });
      qc.invalidateQueries({ queryKey: ["client-items", clientId] });
      toast.success(item ? "Item saved" : "Item added");
      onDone();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!item || !window.confirm(`Delete ${item.name}? Past orders keep their record.`)) return;
    const r = await supabase.from("inventory_items").delete().eq("id", item.id);
    if (r.error) {
      toast.error(errorMessage(r.error));
      return;
    }
    await qc.invalidateQueries({ queryKey: ["admin"] });
    qc.invalidateQueries({ queryKey: ["client-items", clientId] });
    toast.success("Item deleted");
    onDone();
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-4">
        <ItemImage src={preview} alt="" className="size-24 rounded-lg border border-border" />
        <div className="grid gap-1.5">
          <Label htmlFor="it-photo">Photo</Label>
          <Input id="it-photo" type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </div>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="it-name">Item name</Label>
        <Input id="it-name" required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="grid gap-1.5">
          <Label htmlFor="it-cat">Category</Label>
          <Input id="it-cat" list="it-cats" required value={v.category} onChange={(e) => setV({ ...v, category: e.target.value })} />
          <datalist id="it-cats">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="it-sub">Subcategory</Label>
          <Input id="it-sub" value={v.subcategory} onChange={(e) => setV({ ...v, subcategory: e.target.value })} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="it-qty">On hand</Label>
          <Input id="it-qty" type="number" min={0} required value={v.quantity} onChange={(e) => setV({ ...v, quantity: e.target.value })} />
        </div>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="it-desc">Description (shown to client)</Label>
        <Textarea id="it-desc" rows={3} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="it-notes">Internal notes (staff only)</Label>
        <Textarea id="it-notes" rows={2} placeholder="Serial numbers, passcodes, storage location…" value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
      </div>
      <div className="flex items-center justify-between gap-2">
        {item ? (
          <Button type="button" variant="ghost" className="text-destructive" onClick={remove}>
            <Trash2 /> Delete
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save item"}</Button>
      </div>
    </form>
  );
}
