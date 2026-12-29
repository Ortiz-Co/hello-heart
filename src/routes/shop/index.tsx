import { createFileRoute, type ErrorComponentProps } from "@tanstack/react-router";
import { EmptyState } from "@/components/app/page-header";
import { PortalCodeEntry } from "@/components/app/portal-code-entry";
import { errorMessage } from "@/lib/format";

export const Route = createFileRoute("/shop/")({
  head: () => ({
    meta: [
      { title: "Hello Heart - O&C Ordering Portal" },
      { name: "description", content: "Enter your team's access code to order show inventory for your next event." },
      { property: "og:title", content: "Hello Heart - O&C Ordering Portal" },
      { name: "twitter:title", content: "Hello Heart - O&C Ordering Portal" },
      { property: "og:description", content: "Enter your team's access code to order show inventory for your next event." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  errorComponent: ({ error }: ErrorComponentProps) => <EmptyState title="The shop didn't load">{errorMessage(error)}</EmptyState>,
  component: PortalCodeEntry,
});

