import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, PageHeader } from "@/components/app/page-header";
import { adminClientQuery, useAdminMutation, type AdminClient } from "@/lib/admin-queries";
import type { TablesUpdate } from "@/integrations/supabase/types";

export const Route = createFileRoute("/_authenticated/admin/clients/$clientId")({
  head: () => ({
    meta: [
      { title: "Client \u2014 Admin" },
      { name: "description", content: "Review a company profile, team members and billing details in the ordering portal." },
      { property: "og:title", content: "Client \u2014 Admin" },
      { property: "og:description", content: "Review a company profile, team members and billing details in the ordering portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context, params }) => {
    const c = await context.queryClient.ensureQueryData(adminClientQuery(params.clientId));
    if (!c) throw notFound();
  },
  errorComponent: () => <EmptyState title="This client didn't load" />,
  notFoundComponent: () => <EmptyState title="Client not found" />,
  component: ClientPage,
});

const profileFields: { key: keyof TablesUpdate<"clients">; label: string; multiline?: boolean; mono?: boolean }[] = [
  { key: "name", label: "Company name" },
  { key: "contact_name", label: "Main contact" },
  { key: "contact_email", label: "Contact email" },
  { key: "contact_phone", label: "Contact phone" },
  { key: "confirmation_email", label: "Order confirmation email" },
  { key: "fedex_account", label: "FedEx account number", mono: true },
  { key: "ups_account", label: "UPS account number", mono: true },
  { key: "billing_address", label: "Billing address", multiline: true },
  { key: "notes", label: "Internal notes", multiline: true },
];

function ClientPage() {
  const { clientId } = Route.useParams();
  const { data: client } = useSuspenseQuery(adminClientQuery(clientId));
  if (!client) return null;

  return (
    <div>
      <Link to="/admin/settings" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" /> Settings
      </Link>
      <PageHeader
        eyebrow="Company profile"
        title={client.name}
        actions={
          <>
            <Button asChild>
              <Link to="/admin/new-order" search={{ client: client.id }}>New order</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/admin/team" search={{ client: client.id }}>Team</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/admin/inventory" search={{ client: client.id }}>Inventory</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/admin/orders" search={{ client: client.id }}>Orders</Link>
            </Button>
          </>
        }
      />
      <Tabs defaultValue="profile">
        <TabsList className="mb-6">
          <TabsTrigger value="profile">Profile & billing</TabsTrigger>
          <TabsTrigger value="codes">Billing codes ({client.billing_codes.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="profile">
          <div className="grid gap-6">
            <ShopCode clientId={client.id} />
            <ProfileForm client={client} />
          </div>
        </TabsContent>
        <TabsContent value="codes">
          <Codes clientId={client.id} codes={client.billing_codes} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

type ClientRow = AdminClient;

function ShopCode({ clientId }: { clientId: string }) {
  const { data, isPending } = useQuery({
    queryKey: ["admin", "shop-code", clientId],
    queryFn: async () => {
      const { data, error } = await supabase.from("client_shop_codes").select("code").eq("client_id", clientId).maybeSingle();
      if (error) throw error;
      return data?.code ?? "";
    },
  });
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? data ?? "";
  const save = useAdminMutation(
    async (code: string) => {
      if (code === "") return supabase.from("client_shop_codes").delete().eq("client_id", clientId);
      const res = await supabase
        .from("client_shop_codes")
        .upsert({ client_id: clientId, code, updated_at: new Date().toISOString() });
      // Shop codes are unique: the typed code is what picks the shop on the Shop screen.
      if (res.error?.code === "23505") return { error: new Error("That code is already in use. Please choose a different one.") };
      return res;
    },
    { success: "Shop code saved", onDone: () => setDraft(null) },
  );
  const valid = value === "" || /^\d{4}$/.test(value);
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (valid) save.mutate(value);
  }
  return (
    <form onSubmit={onSubmit} className="grid max-w-3xl gap-3 rounded-xl border border-border bg-card p-6 shadow-soft">
      <div className="grid gap-1">
        <Label htmlFor="shop-code">Shop access code</Label>
        <p className="text-sm text-muted-foreground">
          The 4-digit code this client's team types before they can see the shop. Leave it blank to open the shop without a code.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Input
          id="shop-code"
          className="w-32 font-mono text-lg tracking-[0.4em]"
          inputMode="numeric"
          maxLength={4}
          placeholder="••••"
          disabled={isPending}
          value={value}
          onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 4))}
        />
        <Button type="submit" disabled={isPending || save.isPending || !valid || draft === null}>
          Save code
        </Button>
        {!valid && <span className="text-sm text-destructive">Use exactly 4 digits.</span>}
      </div>
    </form>
  );
}

function ProfileForm({ client }: { client: ClientRow }) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(profileFields.map((f) => [f.key, String(client[f.key as keyof ClientRow] ?? "")])),
  );
  const save = useAdminMutation(
    (patch: TablesUpdate<"clients">) => supabase.from("clients").update(patch).eq("id", client.id),
    { success: "Client saved" },
  );
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const patch: Record<string, string | null> = {};
    for (const f of profileFields) {
      const v = (values[f.key] ?? "").trim();
      patch[f.key] = v === "" ? null : v;
    }
    if (!patch["name"]) return;
    save.mutate({ ...patch, name: patch["name"], updated_at: new Date().toISOString() });
  }
  return (
    <form onSubmit={onSubmit} className="grid max-w-3xl gap-5 rounded-xl border border-border bg-card p-6 shadow-soft md:grid-cols-2">
      {profileFields.map((f) => (
        <div key={f.key} className={f.multiline ? "grid gap-1.5 md:col-span-2" : "grid gap-1.5"}>
          <Label htmlFor={`f-${f.key}`}>{f.label}</Label>
          {f.multiline ? (
            <Textarea id={`f-${f.key}`} rows={3} value={values[f.key] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} />
          ) : (
            <Input
              id={`f-${f.key}`}
              className={f.mono ? "font-mono" : undefined}
              value={values[f.key] ?? ""}
              required={f.key === "name"}
              onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
            />
          )}
        </div>
      ))}
      <div className="md:col-span-2">
        <Button type="submit" disabled={save.isPending}>Save changes</Button>
      </div>
    </form>
  );
}

function Codes({
  clientId,
  codes,
}: {
  clientId: string;
  codes: { id: string; code: string; description: string | null; active: boolean }[];
}) {
  const [form, setForm] = useState({ code: "", description: "" });
  const add = useAdminMutation(
    () => supabase.from("billing_codes").insert({ client_id: clientId, code: form.code.trim(), description: form.description.trim() || null }),
    { success: "Billing code added", onDone: () => setForm({ code: "", description: "" }) },
  );
  const toggle = useAdminMutation((v: { id: string; active: boolean }) =>
    supabase.from("billing_codes").update({ active: v.active }).eq("id", v.id),
  );
  const remove = useAdminMutation((id: string) => supabase.from("billing_codes").delete().eq("id", id), { success: "Removed" });
  return (
    <div className="max-w-3xl">
      <form
        className="mb-4 grid gap-2 sm:grid-cols-[180px_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          if (form.code.trim()) add.mutate(undefined);
        }}
      >
        <Input aria-label="Code" placeholder="Code" className="font-mono" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
        <Input aria-label="Description" placeholder="Description / bill-to account" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <Button type="submit" disabled={add.isPending}>Add</Button>
      </form>
      <RowList empty="No billing codes yet.">
        {codes.map((c) => (
          <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 px-4 py-2.5">
            <p className="min-w-0 truncate text-sm">
              <span className="font-mono font-semibold">{c.code}</span>{" "}
              <span className="text-muted-foreground">{c.description}</span>
            </p>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <Switch checked={c.active} onCheckedChange={(v) => toggle.mutate({ id: c.id, active: v })} aria-label={`${c.code} active`} />
              Active
            </label>
            <DeleteButton label={`Remove ${c.code}`} onClick={() => remove.mutate(c.id)} />
          </li>
        ))}
      </RowList>
    </div>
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
