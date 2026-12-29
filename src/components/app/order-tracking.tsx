import { useState, type FormEvent } from "react";
import { Pencil, Save, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAdminMutation } from "@/lib/admin-queries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function OrderTracking({ orderId, tracking, revision }: { orderId: string; tracking: string | null; revision: number }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(tracking ?? "");
  const [openedRevision, setOpenedRevision] = useState(revision);
  const save = useAdminMutation(async (value: string) => {
    const { data, error } = await supabase.from("orders").update({ tracking_number: value.trim() || null })
      .eq("id", orderId).eq("edit_revision", openedRevision).select("id").maybeSingle();
    return { error: error ?? (data ? null : new Error("This order changed. Cancel and reopen tracking before saving.")) };
  }, { success: "Tracking number saved", onDone: () => setEditing(false) });
  function submit(e: FormEvent) { e.preventDefault(); save.mutate(draft); }
  if (!editing) return (
    <div className="flex min-w-0 items-start gap-1">
      <span className="min-w-0 flex-1 break-all">{tracking || "Not added"}</span>
      <Button type="button" variant="ghost" size="icon" className="size-7 shrink-0" aria-label={tracking ? "Edit tracking number" : "Add tracking number"}
        title={tracking ? "Edit tracking number" : "Add tracking number"}
        onClick={() => { setDraft(tracking ?? ""); setOpenedRevision(revision); setEditing(true); }}><Pencil className="size-3.5" /></Button>
    </div>
  );
  return (
    <form onSubmit={submit} className="grid min-w-0 gap-2">
      <Input autoFocus aria-label="Tracking number" maxLength={200} value={draft} disabled={save.isPending} onChange={(e) => setDraft(e.target.value)} />
      <div className="flex justify-end gap-1">
        <Button type="button" size="icon" variant="ghost" aria-label="Cancel tracking edit" title="Cancel" disabled={save.isPending} onClick={() => setEditing(false)}><X className="size-4" /></Button>
        <Button type="submit" size="icon" aria-label="Save tracking number" title="Save tracking number" disabled={save.isPending}><Save className="size-4" /></Button>
      </div>
    </form>
  );
}