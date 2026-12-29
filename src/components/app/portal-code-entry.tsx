import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ShopCodeForm } from "./shop-code-form";
import { unlockPortal } from "@/lib/shop.functions";
import { saveShopPass } from "@/lib/shop-pass";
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
      saveShopPass(result.clientId, result.pass);
      qc.removeQueries({ queryKey: ["shop", "access", result.clientId] });
      await navigate({ to: "/shop/$clientId", params: { clientId: result.clientId }, search: { cat: "", q: "" } });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  return <ShopCodeForm key={tries} eyebrow="Ordering portal" pending={mutation.isPending} wrong={tries > 0} locked={locked} buttonLabel="Open portal" onCode={(code) => mutation.mutate({ data: { code } })} />;
}