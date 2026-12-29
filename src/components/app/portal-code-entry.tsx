import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ShopCodeForm } from "./shop-code-form";
import { unlockPortal } from "@/lib/portal.functions";
import { saveShopPass } from "@/lib/shop-pass";
import { supabase } from "@/integrations/supabase/client";
import { errorMessage } from "@/lib/format";

export function PortalCodeEntry() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [tries, setTries] = useState(0);
  const [locked, setLocked] = useState(false);
  const unlock = useServerFn(unlockPortal);
  const mutation = useMutation({
    mutationFn: unlock,
    onSuccess: async (result) => {
      if (result.kind === "wrong" || result.kind === "locked") {
        setLocked(result.kind === "locked");
        setTries((n) => n + 1);
        return;
      }
      if (result.kind === "admin") {
        const { error } = await supabase.auth.setSession(result.session);
        if (error) throw error;
        saveShopPass("admin", result.pass);
        qc.setQueryData(["admin-gate"], { unlocked: true, hasCode: true });
        await navigate({ to: "/admin", replace: true });
      } else {
        saveShopPass(result.clientId, result.pass);
        qc.removeQueries({ queryKey: ["shop", "access", result.clientId] });
        await navigate({ to: "/shop/$clientId", params: { clientId: result.clientId }, search: { cat: "", q: "" } });
      }
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  return <ShopCodeForm key={tries} eyebrow="Ordering portal" pending={mutation.isPending} wrong={tries > 0} locked={locked} buttonLabel="Open portal" onCode={(code) => mutation.mutate({ data: { code } })} />;
}