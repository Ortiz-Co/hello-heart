import { createFileRoute, Link } from "@tanstack/react-router";
import { PortalCodeEntry } from "@/components/app/portal-code-entry";
import helloHeartLogo from "@/assets/hello-heart-wordmark.svg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Hello Heart - O&C Ordering Portal" },
      {
        name: "description",
        content: "Order show inventory, see event shipping details and track every order with Hello Heart",
      },
      { property: "og:title", content: "Hello Heart - O&C Ordering Portal" },
      { name: "twitter:title", content: "Hello Heart - O&C Ordering Portal" },
      {
        property: "og:description",
        content: "Order show inventory, see event shipping details and track every order with Hello Heart",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-sidebar-border bg-sidebar">
        <div className="mx-auto grid h-16 max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 sm:px-6">
          <img src={helloHeartLogo} alt="Hello Heart" className="brand-wordmark-white h-7 w-auto max-w-[65%]" />
          <Link to="/admin" className="text-sm text-sidebar-foreground hover:underline">Staff sign-in</Link>
        </div>
      </header>

      <main className="px-4 py-6 sm:px-6">
        <PortalCodeEntry />
      </main>

    </div>
  );
}
