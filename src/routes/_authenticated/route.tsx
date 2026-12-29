import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { accessQuery } from "@/lib/access";
import { AdminCodeGate } from "@/components/app/admin-code-gate";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    const access = await context.queryClient.ensureQueryData(accessQuery());
    return { user: data.user, access };
  },
  component: () => (
    <AdminCodeGate>
      <Outlet />
    </AdminCodeGate>
  ),
});
