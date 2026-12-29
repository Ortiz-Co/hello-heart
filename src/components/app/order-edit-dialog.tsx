import { useState, type FormEvent } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { adminInventoryQuery, useAdminMutation } from "@/lib/admin-queries";
import { editableStock, orderEditSchema, type OrderEdit } from "@/lib/order-edit";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type EditableOrder = {
  id: string; order_number: number; client_id: string; event_id: string;
  edit_revision: number; status: string; team_member_name: string;
  team_member_email: string | null; billing_code: string | null;
  shipping_carrier: string; shipping_account: string; notes: string | null;
  order_items: { id: string; item_id: string | null; item_name: string; quantity: number }[];
};

export function OrderEditDialog({ order }: { order: EditableOrder }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline"><Pencil /> Edit order</Button></DialogTrigger>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Edit order #{order.order_number}</DialogTitle></DialogHeader>
        {open ? <OrderEditForm key={order.id} order={order} close={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function OrderEditForm({ order: latestOrder, close }: { order: EditableOrder; close: () => void }) {
  const [order] = useState(latestOrder);
  const { data: inventory } = useSuspenseQuery(adminInventoryQuery(order.client_id));
  const [details, setDetails] = useState<OrderEdit["details"]>({
    team_member_name: order.team_member_name, team_member_email: order.team_member_email ?? "",
    billing_code: order.billing_code ?? "", shipping_carrier: order.shipping_carrier === "ups" ? "ups" : "fedex",
    shipping_account: order.shipping_account, notes: order.notes ?? "",
  });
  const [lines, setLines] = useState<(OrderEdit["lines"][number] & { key: string; name: string })[]>(
    order.order_items.map((line) => ({ key: line.id, line_id: line.id, item_id: line.item_id, name: line.item_name, quantity: line.quantity })),
  );
  const [newProduct, setNewProduct] = useState("");
  const save = useAdminMutation(
    (draft: OrderEdit) => supabase.rpc("admin_edit_order", {
      p_order_id: order.id, p_revision: order.edit_revision,
      p_details: draft.details, p_lines: draft.lines,
    }),
    { success: "Order updated", onDone: close, extraKeys: [["client-items", order.client_id], ["shop"], ["orders"], ["order", order.id]] },
  );
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = orderEditSchema.safeParse({ details, lines: lines.map(({ line_id, item_id, quantity }) => ({ line_id, item_id, quantity })) });
    if (!parsed.success) { toast.error("Check the contact, shipping account and quantities. Keep at least one product."); return; }
    save.mutate(parsed.data);
  }
  function addProduct() {
    const product = inventory.find((item) => item.id === newProduct && item.active);
    if (!product) return;
    setLines((current) => [...current, { key: `new-${product.id}`, line_id: null, item_id: product.id, name: product.name, quantity: 1 }]);
    setNewProduct("");
  }
  return (
    <form onSubmit={onSubmit} className="grid gap-6">
      <fieldset disabled={save.isPending} className="grid gap-6">
        <div className="grid gap-4 sm:grid-cols-2">
          {([
            ["team_member_name", "Team member"], ["team_member_email", "Email"],
            ["billing_code", "Billing code"], ["shipping_account", "Shipping account"],
          ] as const).map(([key, label]) => (
            <div key={key} className="grid min-w-0 gap-1.5">
              <Label htmlFor={`edit-${key}`}>{label}</Label>
              <Input id={`edit-${key}`} type={key === "team_member_email" ? "email" : "text"}
                required={key === "team_member_name" || key === "shipping_account"}
                value={details[key]} onChange={(e) => setDetails((current) => ({ ...current, [key]: e.target.value }))} />
            </div>
          ))}
          <div className="grid gap-1.5">
            <Label htmlFor="edit-carrier">Carrier</Label>
            <Select value={details.shipping_carrier} onValueChange={(value) => { if (value === "ups" || value === "fedex") setDetails((current) => ({ ...current, shipping_carrier: value })); }}>
              <SelectTrigger id="edit-carrier"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="fedex">FedEx</SelectItem><SelectItem value="ups">UPS</SelectItem></SelectContent>
            </Select>
          </div>
        </div>
        <div className="grid gap-3">
          <h3 className="font-display text-lg">Items ordered</h3>
          {lines.map((line) => {
            const originalQty = order.order_items.filter((item) => item.item_id === line.item_id).reduce((sum, item) => sum + item.quantity, 0);
            const product = inventory.find((item) => item.id === line.item_id);
            const max = editableStock(product?.quantity ?? 0, originalQty, order.status === "cancelled");
            return (
              <div key={line.key} className="grid grid-cols-[minmax(0,1fr)_76px_36px] items-center gap-2 border-b border-border pb-3">
                <Label htmlFor={`qty-${line.key}`} className="min-w-0 break-words">{line.name}</Label>
                <Input id={`qty-${line.key}`} aria-label={`Quantity for ${line.name}`} type="number" inputMode="numeric"
                  min={1} max={Math.min(100000, max)} disabled={!line.item_id} value={line.quantity}
                  onChange={(e) => setLines((current) => current.map((item) => item.key === line.key ? { ...item, quantity: Number(e.target.value) } : item))} />
                <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${line.name}`} title={`Remove ${line.name}`}
                  onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}><Trash2 className="size-4" /></Button>
              </div>
            );
          })}
          <div className="flex min-w-0 gap-2">
            <Select value={newProduct} onValueChange={setNewProduct}>
              <SelectTrigger aria-label="Product to add" className="min-w-0 flex-1"><SelectValue placeholder="Select a product" /></SelectTrigger>
              <SelectContent>{inventory.filter((item) => item.active && (order.status === "cancelled" || item.quantity > 0) && !lines.some((line) => line.item_id === item.id)).map((item) => (
                <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>
              ))}</SelectContent>
            </Select>
            <Button type="button" variant="outline" disabled={!newProduct} onClick={addProduct}><Plus /> Add</Button>
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="edit-notes">Notes / warehouse address / payment reference</Label>
          <Textarea id="edit-notes" rows={7} maxLength={4000} value={details.notes} onChange={(e) => setDetails((current) => ({ ...current, notes: e.target.value }))} />
        </div>
      </fieldset>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" disabled={save.isPending} onClick={close}>Cancel</Button>
        <Button type="submit" disabled={save.isPending || lines.length === 0}>{save.isPending ? "Saving…" : "Save changes"}</Button>
      </div>
    </form>
  );
}