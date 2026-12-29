import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useHydrated } from "@tanstack/react-router";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getOrderAiSummary } from "@/lib/order-ai.functions";
import { orderSummarySourceKey, type OrderSummarySource } from "@/lib/order-ai";

export function OrderAiSummary({ orderId, source }: { orderId: string; source: OrderSummarySource }) {
  const getSummary = useServerFn(getOrderAiSummary);
  const hydrated = useHydrated();
  const result = useQuery({
    queryKey: ["admin", "order-ai-summary", orderId, orderSummarySourceKey(source)],
    queryFn: () => getSummary({ data: { orderId } }), enabled: hydrated,
    retry: false, staleTime: Infinity, refetchOnWindowFocus: false,
  });
  const summary = result.data?.status === "complete" ? result.data.summary : null;
  const pending = result.isPending || result.isFetching || result.data?.status === "pending";
  if (result.data?.status === "off") return null;
  return <section aria-label="AI order summary" className="mb-6 rounded-xl border border-border bg-muted/30 p-5">
    <h2 className="flex items-center gap-2 font-display text-xl"><Sparkles className="size-4" aria-hidden="true" />AI order summary</h2>
    <p className="mt-1 text-xs text-muted-foreground">AI-generated overview. Check the original order details before arranging fulfillment.</p>
    {summary ? <dl className="mt-4 grid gap-4 sm:grid-cols-3">
      <div><dt className="text-sm font-semibold">Items</dt><dd className="mt-1 whitespace-pre-line text-sm">{summary.items}</dd></div>
      <div><dt className="text-sm font-semibold">Labor requests</dt><dd className="mt-1 whitespace-pre-line text-sm">{summary.labor}</dd></div>
      <div><dt className="text-sm font-semibold">Comments</dt><dd className="mt-1 whitespace-pre-line text-sm">{summary.comments}</dd></div>
    </dl> : pending ? <p role="status" className="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden="true" />Preparing order summary…</p>
      : <p role="status" className="mt-4 text-sm text-muted-foreground">{result.data?.status === "failed" ? result.data.error : "The summary could not be loaded. Your original order details are unchanged."}</p>}
    {result.data?.status === "pending" || result.isError ? <Button className="mt-3" type="button" variant="outline" disabled={result.isFetching} onClick={() => result.refetch()}>Check summary status</Button> : null}
  </section>;
}
