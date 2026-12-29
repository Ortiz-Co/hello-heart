import { useAdminCompany } from "@/hooks/use-admin-company";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { saveEventsEmail } from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/app/page-header";
import { adminClientsQuery, settingsQuery, useAdminMutation } from "@/lib/admin-queries";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  head: () => ({
    meta: [
      { title: "Settings \u2014 Admin" },
      { name: "description", content: "Manage order confirmation settings." },
      { property: "og:title", content: "Settings \u2014 Admin" },
      { property: "og:description", content: "Manage order confirmation settings." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context }) => {
    if (context.me.isFullAdmin) await context.queryClient.ensureQueryData(settingsQuery());
  },
  component: SettingsPage,
});

function SettingsPage() {
  const { me } = Route.useRouteContext();
  return (
    <div className="max-w-2xl">
      <PageHeader title="Settings" />
      <CompanyProfiles />
      {me.isFullAdmin ? <EventsEmail /> : null}
    </div>
  );
}

function EventsEmail() {
  const { data } = useSuspenseQuery(settingsQuery());
  const [email, setEmail] = useState(data.events_email ?? "");
  const save = useAdminMutation((value: string) => saveEventsEmail({ data: { email: value } }), { success: "Saved" });
  return (
    <section className="mb-8 rounded-xl border border-border bg-card p-6 shadow-soft">
      <h2 className="font-display text-xl">Events email</h2>
      <p id="events-email-help" className="mb-4 mt-1 text-sm text-muted-foreground">
        Each address receives a copy of every order confirmation, for every company. Separate multiple email addresses
        with commas.
      </p>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(email.trim());
        }}
      >
        <Label htmlFor="events-email" className="sr-only">
          Events email
        </Label>
        <Input
          id="events-email"
          type="email"
          multiple
          aria-describedby="events-email-help"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Button type="submit" disabled={save.isPending}>Save</Button>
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
