import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { LockKeyhole } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { getAdminGate, unlockAdmin } from "@/lib/admin-gate.functions";
import { readShopPass, saveShopPass } from "@/lib/shop-pass";
import { errorMessage } from "@/lib/format";
import { supabase } from "@/integrations/supabase/client";

const GATE = "admin";
const gateKey = ["admin-gate"] as const;

/** Shows the admin 4-digit code screen until this browser has entered the code. */
export function AdminCodeGate({ children }: { children: ReactNode }) {
  const check = useServerFn(getAdminGate);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: gateKey,
    queryFn: () => check({ data: { pass: readShopPass(GATE) } }),
    staleTime: 60_000,
  });
  if (data?.unlocked) return <>{children}</>;
  if (isError) {
    return (
      <GateFrame>
        <p className="text-sm text-muted-foreground">This page could not load.</p>
        <Button onClick={() => refetch()}>Try again</Button>
      </GateFrame>
    );
  }
  if (isPending) return <GateFrame><p className="text-sm text-muted-foreground">Loading…</p></GateFrame>;
  return <AdminCodeForm />;
}

/**
 * The admin sign-in screen: the 4-digit code signs staff straight into the admin area.
 * With no code set, it shows the email sign-in passed as children.
 */
export function AdminCodeLogin({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const check = useServerFn(getAdminGate);
  const [hasSession, setHasSession] = useState(false);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: gateKey,
    queryFn: () => check({ data: { pass: readShopPass(GATE) } }),
    staleTime: 60_000,
  });

  useEffect(() => {
    supabase.auth.getSession().then(({ data: s }) => {
      if (s.session) {
        setHasSession(true);
        navigate({ to: "/dashboard", replace: true });
      }
    });
  }, [navigate]);

  if (hasSession) return <GateFrame><p className="text-sm text-muted-foreground">Opening the admin area…</p></GateFrame>;
  if (isError) {
    return (
      <GateFrame>
        <p className="text-sm text-muted-foreground">This page could not load.</p>
        <Button onClick={() => refetch()}>Try again</Button>
      </GateFrame>
    );
  }
  if (isPending) return <GateFrame><p className="text-sm text-muted-foreground">Loading…</p></GateFrame>;
  if (!data.hasCode) return <>{children}</>;
  return <AdminCodeForm signIn />;
}

function GateFrame({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center bg-background px-6">
      <div className="grid w-full max-w-md justify-items-center gap-6 rounded-xl border border-border bg-card p-8 text-center shadow-soft">
        {children}
      </div>
    </div>
  );
}

function AdminCodeForm({ signIn = false }: { signIn?: boolean }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState<"wrong" | "locked" | null>(null);
  const unlock = useServerFn(unlockAdmin);
  const mutation = useMutation({
    mutationFn: async (input: { code: string }) => {
      const res = await unlock({ data: { code: input.code, signIn } });
      if (res.ok && res.session) {
        const { error } = await supabase.auth.setSession(res.session);
        if (error) throw error;
      }
      return res;
    },
    onSuccess: (res) => {
      if (!res.ok) {
        setProblem(res.locked ? "locked" : "wrong");
        setCode("");
        return;
      }
      saveShopPass(GATE, res.pass);
      queryClient.setQueryData(gateKey, { unlocked: true, hasCode: true });
      if (signIn) navigate({ to: "/dashboard", replace: true });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (code.length === 4) mutation.mutate({ code });
  }

  return (
    <GateFrame>
      <form onSubmit={onSubmit} className="grid w-full justify-items-center gap-6">
        <span className="grid size-12 place-items-center rounded-full bg-primary text-primary-foreground">
          <LockKeyhole className="size-6" aria-hidden="true" />
        </span>
        <div className="grid gap-2">
          <h1 className="font-display text-3xl text-foreground">Admin access</h1>
          <p className="text-sm text-muted-foreground">
            {signIn ? "Enter the 4-digit admin code to open the admin area." : "Enter the 4-digit admin code to continue."}
          </p>
        </div>
        <InputOTP
          maxLength={4}
          inputMode="numeric"
          pattern="^[0-9]*$"
          autoFocus
          aria-label="Admin code"
          value={code}
          disabled={mutation.isPending}
          onChange={(v) => {
            setCode(v);
            setProblem(null);
          }}
          onComplete={(v) => mutation.mutate({ code: v })}
        >
          <InputOTPGroup>
            <InputOTPSlot index={0} className="size-14 text-xl" />
            <InputOTPSlot index={1} className="size-14 text-xl" />
            <InputOTPSlot index={2} className="size-14 text-xl" />
            <InputOTPSlot index={3} className="size-14 text-xl" />
          </InputOTPGroup>
        </InputOTP>
        <p role="alert" className="min-h-5 text-sm text-destructive">
          {problem === "wrong" ? "That code didn't work. Please try again." : ""}
        </p>
        <Button type="submit" className="w-full" disabled={code.length !== 4 || mutation.isPending}>
          {mutation.isPending ? "Checking…" : signIn ? "Open admin" : "Continue"}
        </Button>
      </form>
    </GateFrame>
  );
}
