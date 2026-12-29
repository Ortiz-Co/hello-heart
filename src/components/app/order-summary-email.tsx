import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { sendOrderSummary } from "@/lib/orders.functions";

export function OrderSummaryEmail({ orderId }: { orderId: string }) {
  const send = useServerFn(sendOrderSummary);
  const summary = useMutation({
    mutationFn: async () => {
      const result = await send({ data: { orderId } });
      if (!result.sent) throw new Error(result.error ?? "The email could not be sent.");
    },
    onSuccess: () => toast.success("Summary email sent to the order’s team member"),
    onError: (error: Error) => toast.error(error.message),
  });
  return (
    <Button type="button" variant="outline" disabled={summary.isPending} onClick={() => summary.mutate()}>
      {summary.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Mail aria-hidden="true" />}
      {summary.isPending ? "Sending summary…" : "Send summary email"}
    </Button>
  );
}