import { useAdminCompany } from "@/hooks/use-admin-company";
import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Pencil, Save, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { EmptyState, PageHeader } from "@/components/app/page-header";
import { adminClientsQuery, adminClientQuery, useAdminMutation } from "@/lib/admin-queries";
import { isValidCardLast4 } from "@/lib/card-last4";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { AdminClient } from "@/lib/admin-queries";

export const Route = createFileRoute("/_authenticated/admin/team")({
  validateSearch: (s: Record<string, unknown>): { client?: string } =>
    typeof s["client"] === "string" ? { client: s["client"] } : {},
  head: () => ({
    meta: [
      { title: "Team — Admin" },
      { name: "description", content: "Manage client team members and order confirmation contacts." },
      { property: "og:title", content: "Team — Admin" },
      { property: "og:description", content: "Manage client team members and order confirmation contacts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loaderDeps: ({ search }) => ({ client: search.client }),
  loader: async ({ context, deps }) => {
    const clients = await context.queryClient.ensureQueryData(adminClientsQuery());
    const clientId = deps.client ?? clients[0]?.id;
    if (clientId) await context.queryClient.ensureQueryData(adminClientQuery(clientId));
  },
  component: TeamPage,
});

function TeamPage() {
  const clientId = useAdminCompany()?.id;
  if (!clientId) return <EmptyState title="Add a client first" />;
  return (
    <div>
      <PageHeader title="Team" />
      <ClientTeam key={clientId} clientId={clientId} />
    </div>
  );
}

function ClientTeam({ clientId }: { clientId: string }) {
  const { data: client } = useSuspenseQuery(adminClientQuery(clientId));
  if (!client) return <EmptyState title="Client not found" />;
  return <Team clientId={client.id} members={client.team_members} />;
}

type TeamMember = AdminClient["team_members"][number];

function Team({
  clientId,
  members,
}: {
  clientId: string;
  members: TeamMember[];
}) {
  const [form, setForm] = useState({ name: "", email: "", title: "", last4: "" });
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const add = useAdminMutation(
    () =>
      supabase.from("team_members").insert({
        client_id: clientId,
        name: form.name.trim(),
        email: form.email.trim() || null,
        title: form.title.trim() || null,
        credit_card_last4: form.last4 || null,
      }),
    { success: "Team member added", onDone: () => setForm({ name: "", email: "", title: "", last4: "" }) },
  );
  const toggle = useAdminMutation((v: { id: string; active: boolean }) =>
    supabase.from("team_members").update({ active: v.active }).eq("id", v.id),
  );
  const remove = useAdminMutation((id: string) => supabase.from("team_members").delete().eq("id", id), { success: "Removed" });
  const sorted = [...members].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="max-w-5xl">
      <form
        className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_140px_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          if (form.name.trim() && isValidCardLast4(form.last4)) add.mutate(undefined);
        }}
      >
        <Input aria-label="Name" placeholder="Full name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Input aria-label="Email" type="email" placeholder="Email (for confirmations)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <Input aria-label="Title" placeholder="Title / team" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <Input aria-label="Card last 4 digits" placeholder="Card last 4" inputMode="numeric" maxLength={4} pattern="[0-9]{4}" value={form.last4} onChange={(e) => setForm({ ...form, last4: e.target.value })} />
        <Button type="submit" disabled={add.isPending || !isValidCardLast4(form.last4)}>Add</Button>
      </form>
      <RowList empty="No team members yet.">
        {sorted.map((m) => (
          <li key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 px-4 py-2.5 lg:grid-cols-[minmax(0,1fr)_210px_auto_auto]">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{m.name}</p>
              <p className="truncate text-xs text-muted-foreground">{[m.title, m.email].filter(Boolean).join(" · ") || "—"}</p>
            </div>
            <div className="col-span-3 row-start-2 lg:col-span-1 lg:row-auto">
              <MemberCardLast4 member={m} />
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <Switch checked={m.active} onCheckedChange={(v) => toggle.mutate({ id: m.id, active: v })} aria-label={`${m.name} active`} />
              Active
            </label>
            <div className="flex items-center gap-1">
              <Button type="button" variant="ghost" size="icon" title="Edit team member" aria-label={`Edit ${m.name}`} onClick={() => setEditing(m)}><Pencil className="size-4" /></Button>
              <DeleteButton label={`Remove ${m.name}`} onClick={() => remove.mutate(m.id)} />
            </div>
          </li>
        ))}
      </RowList>
      <Dialog open={editing !== null} onOpenChange={(open) => { if (!open) setEditing(null); }}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto" aria-describedby={undefined}>
          <DialogHeader><DialogTitle>Edit team member</DialogTitle></DialogHeader>
          {editing && <MemberEditForm key={editing.id} member={editing} onClose={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MemberCardLast4({ member }: { member: { id: string; name: string; credit_card_last4: string | null } }) {
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? member.credit_card_last4 ?? "";
  const save = useAdminMutation(
    (last4: string) => supabase.from("team_members").update({ credit_card_last4: last4 || null }).eq("id", member.id),
    { success: "Card ending saved", onDone: () => setDraft(null) },
  );
  return (
    <form className="flex items-end gap-2" onSubmit={(e) => {
      e.preventDefault();
      if (isValidCardLast4(value)) save.mutate(value);
    }}>
      <div className="grid gap-1">
        <Label htmlFor={`card-${member.id}`} className="text-xs text-muted-foreground">Card last 4</Label>
        <Input id={`card-${member.id}`} aria-label={`${member.name} card last 4 digits`} className="w-24 font-mono" inputMode="numeric" maxLength={4} pattern="[0-9]{4}" placeholder="—" value={value} onChange={(e) => setDraft(e.target.value)} />
      </div>
      <Button type="submit" variant="outline" size="icon" title="Save card ending" aria-label={`Save ${member.name} card ending`} disabled={save.isPending || draft === null || !isValidCardLast4(value) || value === (member.credit_card_last4 ?? "")}><Save className="size-4" /></Button>
    </form>
  );
}

function MemberEditForm({ member, onClose }: { member: TeamMember; onClose: () => void }) {
  const [form, setForm] = useState({ name: member.name, email: member.email ?? "", title: member.title ?? "", last4: member.credit_card_last4 ?? "" });
  const save = useAdminMutation(
    () => supabase.from("team_members").update({
      name: form.name.trim(), email: form.email.trim() || null,
      title: form.title.trim() || null, credit_card_last4: form.last4 || null,
    }).eq("id", member.id),
    { success: "Team member saved", onDone: onClose },
  );
  return (
    <form className="grid gap-4" onSubmit={(e) => {
      e.preventDefault();
      if (form.name.trim() && isValidCardLast4(form.last4)) save.mutate(undefined);
    }}>
      <div className="grid gap-1.5"><Label htmlFor="edit-member-name">Full name</Label><Input id="edit-member-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
      <div className="grid gap-1.5"><Label htmlFor="edit-member-email">Email</Label><Input id="edit-member-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
      <div className="grid gap-1.5"><Label htmlFor="edit-member-title">Title / team</Label><Input id="edit-member-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
      <div className="grid gap-1.5"><Label htmlFor="edit-member-card">Card last 4</Label><Input id="edit-member-card" inputMode="numeric" maxLength={4} pattern="[0-9]{4}" value={form.last4} onChange={(e) => setForm({ ...form, last4: e.target.value })} /></div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Cancel</Button>
        <Button type="submit" disabled={save.isPending || !form.name.trim() || !isValidCardLast4(form.last4)}><Save className="size-4" />Save changes</Button>
      </div>
    </form>
  );
}

function RowList({ empty, children }: { empty: string; children: ReactNode[] }) {
  if (children.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-soft">{children}</ul>;
}

function DeleteButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      onClick={() => {
        if (window.confirm(`${label}?`)) onClick();
      }}
    >
      <Trash2 />
    </Button>
  );
}
