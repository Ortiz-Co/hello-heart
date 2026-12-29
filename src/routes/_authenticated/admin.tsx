import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { openAdminShop } from "@/lib/admin-shop.functions";
import { saveShopPass } from "@/lib/shop-pass";
import { errorMessage } from "@/lib/format";
import { createFileRoute, Link, Outlet, redirect, retainSearchParams, useLocation } from "@tanstack/react-router";
import { Boxes, CalendarDays, ClipboardPlus, LayoutDashboard, LogOut, Receipt, Settings, Users, Store } from "lucide-react";
import helloHeartLogo from "@/assets/hello-heart-wordmark.svg.asset.json";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { adminClientsQuery } from "@/lib/admin-queries";
import { useAdminCompany } from "@/hooks/use-admin-company";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSignOut } from "@/hooks/use-sign-out";
import { shopAddress } from "@/lib/shop-address";

export const Route = createFileRoute("/_authenticated/admin")({
  validateSearch: (s: Record<string, unknown>): { client?: string } =>
    typeof s["client"] === "string" && s["client"] ? { client: s["client"] } : {},
  search: { middlewares: [retainSearchParams(["client"])] },
  loader: ({ context }) => context.queryClient.ensureQueryData(adminClientsQuery()),
  beforeLoad: ({ context }) => {
    if (!context.access.is_admin) throw redirect({ to: "/dashboard" });
  },
  component: AdminLayout,
});

const nav = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/admin/new-order", label: "New order", icon: ClipboardPlus, exact: false },
  { to: "/admin/orders", label: "Orders", icon: Receipt, exact: false },
  { to: "/admin/events", label: "Events", icon: CalendarDays, exact: false },
  { to: "/admin/inventory", label: "Inventory", icon: Boxes, exact: false },
  { to: "/admin/team", label: "Team", icon: Users, exact: false },
  { to: "/admin/settings", label: "Settings", icon: Settings, exact: false },
] as const;

function AdminLayout() {
  const { access } = Route.useRouteContext();
  const signOut = useSignOut();
  const company = useAdminCompany();
  const { data: companies } = useSuspenseQuery(adminClientsQuery());
  const navigate = Route.useNavigate();
  const location = useLocation();
  const openShop = useServerFn(openAdminShop);
  const shop = useMutation({
    mutationFn: ({ clientId }: { clientId: string; tab: Window }) => openShop({ data: { clientId } }),
    onSuccess: ({ clientId, pass }, { tab }) => {
      saveShopPass(clientId, pass);
      tab.location.replace(`/shop/${shopAddress(clientId)}`);
    },
    onError: (error, { tab }) => {
      tab.close();
      toast.error(errorMessage(error));
    },
  });
  function viewShop() {
    if (!company) return;
    // Open during the click so browsers do not block an asynchronous popup.
    const tab = window.open("about:blank", "_blank");
    if (!tab) {
      toast.error("Please allow pop-ups for this site to open the shop in a new tab.");
      return;
    }
    tab.opener = null;
    shop.mutate({ clientId: company.id, tab });
  }
  function switchCompany(client: string) {
    const section = location.pathname.split("/")[2];
    const to = section === "orders" ? "/admin/orders" : section === "events" ? "/admin/events" : section === "new-order" ? "/admin/new-order" : section === "clients" || section === "settings" ? "/admin/settings" : section === "team" ? "/admin/team" : section === "inventory" ? "/admin/inventory" : "/admin";
    navigate({ to, search: { client } });
  }
  return (
    <div className="min-h-screen bg-background" data-company-theme={company?.name === "Hello Heart CR" ? "hello-heart-cr" : undefined}>
      <header className="sticky top-0 z-40 border-b border-sidebar-border bg-sidebar text-sidebar-foreground">
        <div className="grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <Link to="/admin" className="flex min-w-0 items-center gap-3">
            {company?.name === "Hello Heart" || company?.name === "Hello Heart CR" ? (
              <>
                <img src={helloHeartLogo.url} alt="Hello Heart" className="brand-wordmark-white h-6 w-auto min-w-0" />
                {company?.name === "Hello Heart CR" ? <span className="shrink-0 font-navigation text-sm font-semibold text-sidebar-foreground">CR</span> : null}
              </>
            ) : (
              <span className="truncate font-display text-xl font-semibold text-white">{access.group_name}</span>
            )}
            <span className="shrink-0 rounded bg-sidebar-accent px-1.5 py-0.5 font-navigation text-[10px] font-bold uppercase tracking-widest text-sidebar-primary">
              Admin
            </span>
          </Link>
          <div className="col-span-2 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1 flex min-w-0 flex-wrap sm:flex-nowrap items-center gap-3 font-navigation">
            <Select value={company?.id ?? ""} onValueChange={switchCompany}>
              <SelectTrigger aria-label="Company" className="w-full sm:w-48 border-sidebar-border bg-sidebar-accent text-sidebar-foreground">
                <SelectValue placeholder="Select company" />
              </SelectTrigger>
              <SelectContent>{companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
            <button type="button" disabled={!company || shop.isPending} onClick={viewShop} title="Open shop in a new tab" className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-3 text-sm font-medium text-sidebar-primary transition-colors hover:bg-sidebar-accent hover:text-white disabled:opacity-50">
              <Store className="size-4" aria-hidden="true" /> {shop.isPending ? "Opening shop…" : "View shop"}
            </button>
            <button
              type="button"
              onClick={signOut}
              className="inline-flex h-9 shrink-0 whitespace-nowrap items-center gap-2 rounded-md px-3 text-sm font-medium text-sidebar-primary transition-colors hover:bg-sidebar-accent hover:text-white"
            >
              <LogOut className="size-4" aria-hidden="true" /> Sign out
            </button>
          </div>
        </div>
      </header>
      <div className="md:grid md:grid-cols-[256px_minmax(0,1fr)]">
        <aside className="border-sidebar-border bg-sidebar text-sidebar-foreground md:sticky md:top-16 md:h-[calc(100vh-4rem)] md:overflow-y-auto md:border-r">
          <nav className="flex gap-1 overflow-x-auto px-3 py-3 md:flex-col md:overflow-visible md:py-6" aria-label="Admin">
            {nav.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                activeOptions={{ exact: n.exact }}
                className="flex items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-foreground/85 transition-colors hover:bg-sidebar-accent hover:text-white data-[status=active]:bg-sidebar-accent/80 data-[status=active]:font-semibold data-[status=active]:text-white"
              >
                <n.icon className="size-4 shrink-0 text-sidebar-primary" aria-hidden="true" />
                {n.label}
              </Link>
            ))}
          </nav>
        </aside>
        <main className="min-w-0 px-6 py-10 lg:px-10">
          <div key={company?.id}><Outlet /></div>
        </main>
      </div>
    </div>
  );
}
