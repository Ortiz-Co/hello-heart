import { useAdminCompany } from "@/hooks/use-admin-company";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/app/page-header";
import { adminClientsQuery, settingsQuery, useAdminMutation } from "@/lib/admin-queries";
import { eventsEmailRecipients } from "@/lib/order-email";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  head: () => ({
    meta: [
      { title: "Settings \u2014 Admin" },
      { name: "description", content: "Manage order confirmation settings and staff access." },
      { property: "og:title", content: "Settings \u2014 Admin" },
      { property: "og:description", content: "Manage order confirmation settings and staff access." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(settingsQuery()).then(() => undefined),
  component: SettingsPage,
});

function SettingsPage() {
  const { data } = useSuspenseQuery(settingsQuery());
  const [eventsEmail, setEventsEmail] = useState(data.group.events_email ?? "");
  const [invite, setInvite] = useState("");
  const saveEmail = useAdminMutation(
    (email: string) =>
      supabase.from("admin_groups").update({ events_email: eventsEmailRecipients(email).join(", ") || null }).eq("id", data.group.id),
    { success: "Saved" },
  );
  const addInvite = useAdminMutation((email: string) => supabase.from("staff_invites").insert({ email }), {
    success: "Staff member added",
    onDone: () => setInvite(""),
  });
  const removeInvite = useAdminMutation((id: string) => supabase.from("staff_invites").delete().eq("id", id), {
    success: "Removed",
  });

  return (
    <div className="max-w-2xl">
      <PageHeader title="Settings" />
      <CompanyProfiles />
      <section className="mb-8 rounded-xl border border-border bg-card p-6 shadow-soft">
        <h2 className="font-display text-xl">Events email</h2>
        <p id="events-email-help" className="mb-4 mt-1 text-sm text-muted-foreground">Each address receives a copy of every order confirmation. Separate multiple email addresses with commas.</p>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            saveEmail.mutate(eventsEmail.trim());
          }}
        >
          <Label htmlFor="events-email" className="sr-only">
            Events email
          </Label>
          <Input id="events-email" type="email" multiple aria-describedby="events-email-help" value={eventsEmail} onChange={(e) => setEventsEmail(e.target.value)} />
          <Button type="submit" disabled={saveEmail.isPending}>Save</Button>
        </form>
      </section>

      <AdminCodeCard current={data.group.code ?? ""} />

      <section className="rounded-xl border border-border bg-card p-6 shadow-soft">
        <h2 className="font-display text-xl">Staff</h2>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">
          People who sign in with these emails get full admin access.
        </p>
        <form
          className="mb-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (invite.trim()) addInvite.mutate(invite.trim().toLowerCase());
          }}
        >
          <Input type="email" aria-label="Staff email" placeholder="Staff email address" value={invite} onChange={(e) => setInvite(e.target.value)} />
          <Button type="submit" disabled={addInvite.isPending}>Add staff</Button>
        </form>
        {data.invites.length === 0 ? (
          <p className="text-sm text-muted-foreground">No other staff added yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {data.invites.map((i) => (
              <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2">
                <span className="truncate text-sm">{i.email}</span>
                <Button variant="ghost" size="icon" aria-label={`Remove ${i.email}`} onClick={() => removeInvite.mutate(i.id)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function AdminCodeCard({ current }: { current: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? current;
  const save = useAdminMutation(
    async (code: string) => {
      const { data: result, error } = await supabase.rpc("set_admin_code", { p_code: code });
      if (error) return { error };
      if (result === "wait") return { error: new Error("The code can be changed once an hour. Please try again later.") };
      if (result === "taken") return { error: new Error("That code can't be used. Please pick a different one.") };
      return { error: null };
    },
    { success: "Admin code saved", onDone: () => setDraft(null) },
  );
  const valid = /^\d{4}$/.test(value);
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (valid) save.mutate(value);
  }
  return (
    <section className="mb-8 rounded-xl border border-border bg-card p-6 shadow-soft">
      <h2 className="font-display text-xl">Admin access code</h2>
      <p className="mb-4 mt-1 text-sm text-muted-foreground">
        The 4-digit code that opens this admin area. It can be changed once an hour.
      </p>
      <form onSubmit={onSubmit} className="flex flex-wrap items-center gap-3">
        <Label htmlFor="admin-code" className="sr-only">
          Admin access code
        </Label>
        <Input
          id="admin-code"
          className="w-32 font-mono text-lg tracking-[0.4em]"
          inputMode="numeric"
          maxLength={4}
          placeholder="••••"
          value={value}
          onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 4))}
        />
        <Button type="submit" disabled={save.isPending || !valid || draft === null}>
          Save code
        </Button>
        {!valid && <span className="text-sm text-destructive">Use exactly 4 digits.</span>}
      </form>
    </section>
  );
}

function CompanyProfiles() {
  const company = useAdminCompany();
  const { data: clients } = useQuery(adminClientsQuery());
  if (!clients?.length) return null;
  return (
    <section className="mb-8 rounded-xl border border-border bg-card p-6 shadow-soft">
      <h2 className="font-display text-xl">Company profile</h2>
      <p className="mb-4 mt-1 text-sm text-muted-foreground">
        Shop access code, order confirmation email, carrier accounts and billing codes.
      </p>
      <ul className="grid gap-2">
        {clients.filter((c) => c.id === company?.id).map((c) => (
          <li key={c.id}>
            <Link to="/admin/clients/$clientId" params={{ clientId: c.id }} className="text-sm font-medium text-link hover:underline">
              Open {c.name} profile
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
