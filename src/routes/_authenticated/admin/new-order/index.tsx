import { useAdminCompany } from "@/hooks/use-admin-company";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowRight, CalendarDays, MapPin, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EventPicker } from "@/components/app/event-picker";
import { EmptyState, PageHeader } from "@/components/app/page-header";
import { adminClientsQuery } from "@/lib/admin-queries";
import { teamQuery, upcomingEventsQuery } from "@/lib/ordering-queries";
import { fmtDate, fmtRange } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin/new-order/")({
  validateSearch: (s: Record<string, unknown>): { client?: string } => {
    const c = s["client"];
    return typeof c === "string" && c ? { client: c } : {};
  },
  head: () => ({
    meta: [
      { title: "New order \u2014 Admin" },
      { name: "description", content: "Choose a company, team member and event for a new order." },
      { property: "og:title", content: "New order \u2014 Admin" },
      { property: "og:description", content: "Choose a company, team member and event for a new order." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(adminClientsQuery()),
  component: StartOrder,
});

function StartOrder() {
  const navigate = useNavigate();
  const company = useAdminCompany();
  const clientId = company?.id ?? "";
  const [memberId, setMemberId] = useState("");
  const [eventId, setEventId] = useState("");

  const { data: team = [], isLoading: teamLoading } = useQuery({ ...teamQuery(clientId), enabled: !!clientId });
  const { data: events = [], isLoading: eventsLoading } = useQuery({ ...upcomingEventsQuery(clientId), enabled: !!clientId });
  const members = team.filter((m) => m.active);

  return (
    <div>
      <PageHeader
        eyebrow="Orders"
        title="New order"
        description="Enter an order on a client's behalf: choose the client, the team member it's for and the show."
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <section className="rounded-xl border border-border bg-card p-6 shadow-soft">
          <StepLabel n={1} title="Which client?" />
          <div className="mt-4 grid gap-1.5">
            <p className="text-sm font-medium">Client</p>
            <p className="font-medium">{company?.name}</p>
          </div>

          <div className="mt-8">
            <StepLabel n={2} title="Who is the order for?" />
            <div className="mt-4 grid gap-1.5">
              <Label htmlFor="member">Team member</Label>
              <Select value={memberId} onValueChange={setMemberId} disabled={!clientId}>
                <SelectTrigger id="member" className="h-11">
                  <SelectValue placeholder="Select a team member" />
                </SelectTrigger>
                <SelectContent>
                  {members.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name}
                      {m.title ? <span className="text-muted-foreground"> · {m.title}</span> : null}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {clientId && !teamLoading && members.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  This client has no team members yet.{" "}
                  <Link to="/admin/team" search={{ client: clientId }} className="text-link hover:underline">
                    Add them on the Team page
                  </Link>
                  .
                </p>
              ) : null}
            </div>
          </div>

          <div className="mt-8">
            <StepLabel n={3} title="Which event is it for?" />
            <div className="mt-4 grid gap-1.5">
              <Label htmlFor="event">Upcoming event</Label>
              <EventPicker id="event" events={events} value={eventId} onChange={setEventId} disabled={!clientId} showDates />
            </div>
          </div>

          <Button
            size="lg"
            className="mt-8 w-full shadow-lift"
            disabled={!memberId || !eventId}
            onClick={() =>
              navigate({ to: "/admin/new-order/$eventId", params: { eventId }, search: { member: memberId } })
            }
          >
            Choose items <ArrowRight />
          </Button>
        </section>

        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Upcoming shows
          </h2>
          {!clientId ? (
            <EmptyState title="Pick a client">Their upcoming shows will appear here.</EmptyState>
          ) : eventsLoading ? null : events.length === 0 ? (
            <EmptyState title="No upcoming events for this client">
              <Link to="/admin/events" className="text-link hover:underline">
                Add an event
              </Link>{" "}
              to start taking orders for it.
            </EmptyState>
          ) : (
            <ul className="grid gap-3">
              {events.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => setEventId(e.id)}
                    aria-pressed={e.id === eventId}
                    className={cn(
                      "w-full rounded-xl border bg-card p-5 text-left transition-all hover:border-primary/50",
                      e.id === eventId ? "border-primary shadow-lift ring-1 ring-primary" : "border-border shadow-soft",
                    )}
                  >
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                      <p className="truncate font-display text-xl text-foreground">{e.name}</p>
                      {e.shipping_deadline ? (
                        <span className="shrink-0 rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-foreground">
                          Ship by {fmtDate(e.shipping_deadline, "MMMM d")}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays className="size-4" aria-hidden="true" /> {fmtRange(e.start_date, e.end_date, e.date_label)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="size-4" aria-hidden="true" />
                        {[e.venue, e.city].filter(Boolean).join(", ") || "Venue TBA"}
                      </span>
                      {e.delivery_date ? (
                        <span className="inline-flex items-center gap-1.5">
                          <Truck className="size-4" aria-hidden="true" /> Deliver {fmtDate(e.delivery_date, "MMMM d")}
                        </span>
                      ) : null}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function StepLabel({ n, title }: { n: number; title: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
        {n}
      </span>
      <h2 className="font-display text-xl text-foreground">{title}</h2>
    </div>
  );
}
