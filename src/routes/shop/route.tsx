import { createFileRoute, Link, Outlet, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { EmptyState } from "@/components/app/page-header";
import { ShopUserMenu } from "@/components/app/shop-user-menu";
import { shopAccessQuery } from "@/lib/shop-queries";
import ortizLogo from "@/assets/ortiz-and-co-logo-reversed.svg";
import helloHeartLogo from "@/assets/hello-heart-wordmark.svg";
import { shopClientId } from "@/lib/shop-address";

export const Route = createFileRoute("/shop")({
  // Load the company's name and logo here so the top bar renders them on the first paint.
  loader: async ({ context, location }) => {
    const id = shopClientId(location.pathname.split("/")[2] ?? "");
    if (!id) return { brand: null };
    const access = await context.queryClient.ensureQueryData(shopAccessQuery(id));
    return { brand: access ? { name: access.name, logo: access.logo_url } : null };
  },
  errorComponent: () => <EmptyState title="The shop didn't load">Please refresh and try again.</EmptyState>,
  notFoundComponent: () => <EmptyState title="Page not found" />,
  component: ShopLayout,
});

// The client's logo remains primary, with a small provider credit beside it.
function ShopLayout() {
  const { clientId } = useParams({ strict: false });
  const loaded = Route.useLoaderData();
  // Arriving from the /shop code screen does not re-run this layout's loader, so also read the shared access query.
  const { data: access } = useQuery({ ...shopAccessQuery(clientId ?? ""), enabled: !!clientId });
  const brand = access ? { name: access.name, logo: access.logo_url } : clientId ? loaded.brand : null;
  return (
    <div className="shop-shell min-h-screen bg-background" data-company-theme={brand?.name === "Hello Heart CR" ? "hello-heart-cr" : undefined}>
      <header className="sticky top-0 z-30 border-b border-sidebar-border bg-sidebar text-sidebar-foreground">
        <div className="mx-auto grid h-16 max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 sm:px-6">
          {clientId ? (
            <div className="flex min-w-0 items-center gap-3 sm:gap-5">
            <Link to="/shop/$clientId" params={{ clientId }} className="flex min-w-0 shrink items-center gap-2">
              {brand?.name === "Hello Heart CR" ? (
                <>
                  <img src={helloHeartLogo} alt="Hello Heart" className="brand-wordmark-white h-6 w-auto min-w-0 max-w-full" />
                  <span className="shrink-0 font-navigation text-sm font-semibold text-sidebar-foreground">CR</span>
                </>
              ) : brand?.name === "Hello Heart" ? (
                <img src={helloHeartLogo} alt={brand.name} className="brand-wordmark-white h-6 w-auto max-w-full" />
              ) : brand?.logo ? (
                <img src={brand.logo} alt={brand.name} className="h-6 w-auto max-w-full" />
              ) : (
                <span className="truncate font-navigation text-lg font-semibold text-sidebar-foreground">{brand?.name ?? ""}</span>
              )}
            </Link>
            <div className="flex shrink-0 flex-col gap-1 border-l border-sidebar-foreground/25 pl-3 sm:pl-5">
              <span className="font-navigation text-[10px] leading-none text-sidebar-foreground/70">powered by</span>
              <img src={ortizLogo} alt="Ortiz&Co." width={240} height={43} className="h-auto w-20 sm:w-24" />
            </div>
            </div>
          ) : (
            <span className="font-navigation text-lg font-semibold text-sidebar-foreground">Shop</span>
          )}
          <div className="flex shrink-0 items-center gap-2">
            {clientId ? <ShopUserMenu clientId={clientId} /> : null}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10">
        <Outlet />
      </main>
    </div>
  );
}
