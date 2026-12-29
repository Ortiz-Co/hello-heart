import type { TemplateEntry } from "./registry";
import { OrderMessage, previewOrder, type OrderMessageProps } from "./order-message";
function OrderConfirmation(props: OrderMessageProps) { return <OrderMessage {...props} />; }
export const template = {
  component: OrderConfirmation,
  subject: ({ order = previewOrder }) => `Order #${order.orderNumber} confirmed – ${order.event.name}`,
  displayName: "Order confirmation", previewData: { order: previewOrder },
} satisfies TemplateEntry;
