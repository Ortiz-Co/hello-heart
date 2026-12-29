import { useState, type FormEvent } from "react";
import { LockKeyhole } from "lucide-react";
import { useHydrated } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";

/** The 4-digit shop code screen. Remount it (change `key`) after a wrong code to clear the boxes. */
export function ShopCodeForm({
  eyebrow,
  pending,
  wrong,
  locked = false,
  buttonLabel = "Open the shop",
  onCode,
}: {
  eyebrow: string;
  pending: boolean;
  wrong: boolean;
  locked?: boolean;
  buttonLabel?: string;
  onCode: (code: string) => void;
}) {
  const hydrated = useHydrated();
  const [code, setCode] = useState("");
  const [edited, setEdited] = useState(false);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (code.length === 4) onCode(code);
  }

  return (
    <div className="mx-auto grid max-w-md place-items-center py-4 sm:py-12">
      <form onSubmit={onSubmit} className="grid w-full min-w-0 justify-items-center gap-6 rounded-xl border border-border bg-card p-5 text-center shadow-soft sm:p-8">
        <span className="grid size-12 place-items-center rounded-full bg-primary text-primary-foreground">
          <LockKeyhole className="size-6" aria-hidden="true" />
        </span>
        <div className="grid gap-2">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">{eyebrow}</p>
          <h1 className="font-display text-3xl text-foreground">Enter your access code</h1>
          <p className="text-sm text-muted-foreground">Type the 4-digit code your team was given.</p>
        </div>
        <InputOTP
          maxLength={4}
          inputMode="numeric"
          pattern="^[0-9]*$"
          autoFocus
          aria-label="Access code"
          value={code}
          disabled={!hydrated || pending}
          onChange={(v) => {
            setCode(v);
            setEdited(true);
          }}
          onComplete={(v) => onCode(v)}
        >
          <InputOTPGroup>
            <InputOTPSlot index={0} className="size-14 text-xl" />
            <InputOTPSlot index={1} className="size-14 text-xl" />
            <InputOTPSlot index={2} className="size-14 text-xl" />
            <InputOTPSlot index={3} className="size-14 text-xl" />
          </InputOTPGroup>
        </InputOTP>
        <p role="alert" className="min-h-5 text-sm text-destructive">
          {!locked && wrong && !edited ? "That code didn't work. Please try again." : ""}
        </p>
        <Button type="submit" className="w-full" disabled={!hydrated || code.length !== 4 || pending}>
          {pending ? "Checking…" : buttonLabel}
        </Button>
      </form>
    </div>
  );
}
