import type { TemplateEntry } from "./registry";
import { OrderMessage, previewOrder, type OrderMessageProps } from "./order-message";
function OrderSummary(props: OrderMessageProps) { return <OrderMessage {...props} summaryOnly />; }
export const template = {
  component: OrderSummary,
  subject: ({ order = previewOrder }) => `Order #${order.orderNumber} summary – ${order.event.name}`,
  displayName: "Team order summary", previewData: { order: previewOrder },
} satisfies TemplateEntry;
