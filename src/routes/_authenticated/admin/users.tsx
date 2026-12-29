import { createFileRoute, redirect } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/app/page-header";
import { adminClientsQuery, peopleQuery, useAdminMutation } from "@/lib/admin-queries";
import { addPerson, setPersonAccess, type Person } from "@/lib/people.functions";

export const Route = createFileRoute("/_authenticated/admin/users")({
  head: () => ({
    meta: [
      { title: "Users — Admin" },
      { name: "description", content: "Choose who can open the admin area and which companies they see." },
    ],
  }),
  beforeLoad: ({ context }) => {
    if (!context.me.isFullAdmin) throw redirect({ to: "/admin" });
  },
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(peopleQuery()),
      context.queryClient.ensureQueryData(adminClientsQuery()),
    ]);
  },
  component: UsersPage,
});

const fullName = (p: Person) => [p.first_name, p.last_name].filter(Boolean).join(" ") || p.email;

function UsersPage() {
  const { me } = Route.useRouteContext();
  const { data: people } = useSuspenseQuery(peopleQuery());
  const { data: companies } = useSuspenseQuery(adminClientsQuery());
  const [editing, setEditing] = useState<Person | "new" | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const setActive = useAdminMutation(
    (p: Person) =>
      setPersonAccess({
        data: { id: p.id, is_full_admin: p.is_full_admin, client_ids: p.client_ids, is_active: !p.is_active },
      }),
    { success: "Access updated", onDone: () => setRemoving(null) },
  );
  const sees = (p: Person) =>
    p.is_full_admin
      ? "Full admin"
      : companies
          .filter((c) => p.client_ids.includes(c.id))
          .map((c) => c.name)
          .join(", ") || "No companies";
  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Users"
        description="People who can open this admin area with their Ortiz&Co. Microsoft account."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus /> Add person
          </Button>
        }
      />
      <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-soft">
        {people.map((p) => {
          const fixed = p.is_owner || p.id === me.id;
          return (
            <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <div className="min-w-0 flex-1 basis-60">
                <p className={`truncate text-sm font-medium ${p.is_active ? "" : "text-muted-foreground line-through"}`}>
                  {fullName(p)}
                  {p.id === me.id ? " (you)" : ""}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {p.email}
                  {p.has_signed_in ? "" : " · Hasn't signed in yet"}
                </p>
              </div>
              <span className="text-sm">{p.is_active ? sees(p) : "Access removed"}</span>
              {fixed ? (
                <span className="text-xs text-muted-foreground">{p.is_owner ? "Always has access" : ""}</span>
              ) : (
                <div className="flex items-center gap-1">
                  {p.is_active ? (
                    <Button variant="ghost" size="icon" aria-label={`Edit ${fullName(p)}`} title="Edit access" onClick={() => setEditing(p)}>
                      <Pencil className="size-4" />
                    </Button>
                  ) : null}
                  <Button
                    variant={removing === p.id ? "destructive" : "ghost"}
                    size="sm"
                    disabled={setActive.isPending}
                    onBlur={() => setRemoving(null)}
                    onClick={() => (p.is_active && removing !== p.id ? setRemoving(p.id) : setActive.mutate(p))}
                  >
                    {!p.is_active ? "Restore" : removing === p.id ? "Confirm removal" : "Remove access"}
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <Dialog open={editing !== null} onOpenChange={(open) => { if (!open) setEditing(null); }}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Add person" : "Edit access"}</DialogTitle>
          </DialogHeader>
          {editing ? (
            <PersonForm
              key={editing === "new" ? "new" : editing.id}
              person={editing === "new" ? null : editing}
              companies={companies}
              onDone={() => setEditing(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PersonForm({
  person,
  companies,
  onDone,
}: {
  person: Person | null;
  companies: { id: string; name: string }[];
  onDone: () => void;
}) {
  const [name, setName] = useState({ first: "", last: "", email: "" });
  const [full, setFull] = useState(person?.is_full_admin ?? false);
  const [picked, setPicked] = useState<string[]>(person?.client_ids ?? []);
  const save = useAdminMutation(
    (_: void) => {
      const access = { is_full_admin: full, client_ids: picked };
      return person
        ? setPersonAccess({ data: { id: person.id, is_active: person.is_active, ...access } })
        : addPerson({ data: { first_name: name.first, last_name: name.last, email: name.email, ...access } });
    },
    { success: person ? "Access updated" : "Person added", onDone },
  );
  return (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      {person ? (
        <p className="text-sm">
          {fullName(person)} <span className="text-muted-foreground">{person.email}</span>
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="person-first">First name</Label>
            <Input id="person-first" required value={name.first} onChange={(e) => setName({ ...name, first: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="person-last">Last name</Label>
            <Input id="person-last" value={name.last} onChange={(e) => setName({ ...name, last: e.target.value })} />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="person-email">Work email</Label>
            <Input id="person-email" type="email" required placeholder="name@ortizandco.com" value={name.email} onChange={(e) => setName({ ...name, email: e.target.value })} />
          </div>
        </div>
      )}
      <fieldset className="grid gap-3">
        <legend className="mb-3 text-sm font-medium">What they can see</legend>
        <label className="flex items-start gap-3 text-sm">
          <Checkbox className="mt-0.5" checked={full} onCheckedChange={(v) => setFull(v === true)} />
          <span>
            Full admin
            <span className="block text-xs text-muted-foreground">Every company, plus this Users page and shared settings.</span>
          </span>
        </label>
        {companies.map((c) => (
          <label key={c.id} className="flex items-center gap-3 text-sm">
            <Checkbox
              disabled={full}
              checked={full || picked.includes(c.id)}
              onCheckedChange={(v) => setPicked(v === true ? [...picked, c.id] : picked.filter((id) => id !== c.id))}
            />
            {c.name}
          </label>
        ))}
      </fieldset>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onDone}>Cancel</Button>
        <Button type="submit" disabled={save.isPending || (!full && picked.length === 0)}>{person ? "Save access" : "Add person"}</Button>
      </div>
    </form>
  );
}
