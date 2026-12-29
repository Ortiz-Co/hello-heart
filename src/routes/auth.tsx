import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useState } from "react";
import companyLogo from "@/assets/ortiz-and-co-logo.svg";
import { getMe } from "@/lib/people.functions";

const PROBLEMS: Record<string, string> = {
  setup: "Sign-in isn't set up yet. An admin still needs to finish the site's settings.",
  declined: "Microsoft sign-in was cancelled or not allowed. Please try again.",
  expired: "That sign-in took too long. Please try again.",
  secret: "Microsoft didn't accept this site's client secret. An admin needs to update it.",
  refused: "Microsoft didn't accept the sign-in. If it keeps happening, tell an admin.",
  not_added: "You don't have access yet. Ask an admin to add your work email.",
  removed: "Your access has been removed. Ask an admin if you need it back.",
  conflict: "This email is already connected to another Microsoft account. Ask an admin for help.",
  failed: "Something went wrong on our side. Please try again in a minute.",
};

type Search = { problem?: string; missing?: string; as?: string; signedout?: string };

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Staff sign-in — Ordering Portal" },
      { name: "description", content: "Ortiz&Co. staff sign-in for the Hello Heart ordering portal." },
      { property: "og:title", content: "Staff sign-in — Ordering Portal" },
      { property: "og:description", content: "Ortiz&Co. staff sign-in for the Hello Heart ordering portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): Search => {
    const text = (name: string) => (search[name] == null ? {} : { [name]: String(search[name]).slice(0, 200) });
    return { ...text("problem"), ...text("as"), ...text("missing"), ...text("signedout") };
  },
  beforeLoad: async () => {
    if (await getMe().catch(() => null)) throw redirect({ to: "/admin" });
  },
  component: AuthPage,
});

function AuthPage() {
  const { problem, as, missing, signedout } = Route.useSearch();
  const [opening, setOpening] = useState(false);
  const message = problem ? (PROBLEMS[problem] ?? PROBLEMS["failed"]) : null;
  const account = as && /^[^\s@<>]+@[^\s@<>]+$/.test(as) ? as : null;
  const names = missing && /^[A-Z_,]+$/.test(missing) ? missing.replaceAll(",", ", ") : null;
  return (
    <main className="grid min-h-dvh place-items-center bg-background px-6 py-10">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-8 shadow-soft sm:p-10">
        <img src={companyLogo} alt="Ortiz&Co." width={240} height={43} className="h-[30px] w-auto" />
        <h1 className="mt-10 font-display text-3xl text-foreground">
          {signedout ? "You're signed out" : "Hello Heart ordering portal"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">Sign in to manage orders, events and inventory.</p>
        {message ? (
          <div className="mt-6 rounded-lg bg-destructive/10 px-4 py-3 text-sm" role="alert">
            <p className="font-medium text-destructive">{message}</p>
            {names ? <p className="mt-1 text-foreground">Missing: {names}</p> : null}
            {account ? <p className="mt-1 text-foreground">You signed in as {account}.</p> : null}
          </div>
        ) : null}
        <a
          // Let people choose the account when the last one didn't work or they just signed out.
          href={`/api/auth/login${problem || signedout ? "?pick=1" : ""}`}
          onClick={() => setOpening(true)}
          className="mt-8 flex h-12 w-full items-center justify-center gap-3 rounded-md bg-foreground text-sm font-semibold text-background transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <svg viewBox="0 0 21 21" className="size-5" aria-hidden="true">
            <path fill="#f25022" d="M1 1h9v9H1z" />
            <path fill="#7fba00" d="M11 1h9v9h-9z" />
            <path fill="#00a4ef" d="M1 11h9v9H1z" />
            <path fill="#ffb900" d="M11 11h9v9h-9z" />
          </svg>
          {opening ? "Opening Microsoft…" : "Sign in with Microsoft"}
        </a>
        <p className="mt-4 text-sm text-muted-foreground">
          Use your Ortiz&Co. work account. Here to place an order?{" "}
          <Link to="/" className="font-medium text-link hover:underline">Enter your access code</Link>
        </p>
      </div>
    </main>
  );
}
