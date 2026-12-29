import { createFileRoute, redirect } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/app/brand";
import { useSignOut } from "@/hooks/use-sign-out";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Portal \u2014 Admin" },
      { name: "description", content: "Review access to the staff ordering portal." },
      { property: "og:title", content: "Portal \u2014 Admin" },
      { property: "og:description", content: "Review access to the staff ordering portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: ({ context }) => {
    if (context.access.is_admin) throw redirect({ to: "/admin", replace: true });
  },
  component: NoAccess,
});

function NoAccess() {
  const { access } = Route.useRouteContext();
  const signOut = useSignOut();
  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="max-w-md text-center">
        <BrandMark className="text-2xl" />
        <h1 className="mt-8 text-3xl font-semibold">This account doesn't have staff access</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          <strong className="text-foreground">{access.email}</strong> isn't on the staff list. Ask an
          admin to add this email under Settings, then sign in again.
        </p>
        <Button variant="outline" className="mt-6" onClick={signOut}>
          Sign out
        </Button>
      </div>
    </main>
  );
}
