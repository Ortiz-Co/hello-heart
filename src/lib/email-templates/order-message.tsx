import { Body, Container, Head, Heading, Html, Img, Preview, Section, Text } from "@react-email/components";
import { lastFour, orderEmailSections, type OrderEmailData } from "@/lib/order-email";
import emailLogo from "@/assets/ortiz-co-email-logo.png.asset.json";

export interface OrderMessageProps { order?: OrderEmailData }
export const previewOrder: OrderEmailData = {
  orderNumber: 1234, createdAt: "2026-12-22", clientName: "Hello Heart", teamMemberName: "Sample team member",
  event: { name: "Sample show", startDate: "2027-01-15", endDate: null, venue: "Convention Center", city: "New York", booth: "101", shippingAddress: "Sample warehouse address", shippingDeadline: "2027-01-08" },
  items: [{ name: "Exhibit banner", category: "Exhibits", quantity: 2 }], shippingCarrier: "ups", shippingAccount: "1234", billingCode: "Sample billing code", notes: "Advanced Warehouse Address\n123 Sample Street\nSuite 100\nOrlando, FL, 32824\nUnited States\n\nNotes\nPlease label the boxes for our booth.\n\nAdditional labor requested\nHelp setting up the exhibit banner.\n\nPayment\nSample team member — card ending 4444", status: "submitted", trackingNumber: null,
};
function date(value: string | null) {
  if (!value) return "";
  const parsed = new Date(value.length === 10 ? `${value}T12:00:00Z` : value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}
export function OrderMessage({ order = previewOrder, summaryOnly = false }: OrderMessageProps & { summaryOnly?: boolean }) {
  const event = order.event;
  const sections = orderEmailSections(order.notes);
  const rows = [
    ["Client", order.clientName], ["Team member", order.teamMemberName], ["Event", event.name],
    ["Dates", [date(event.startDate), event.endDate && event.endDate !== event.startDate ? date(event.endDate) : ""].filter(Boolean).join(" – ") || event.dateLabel || "TBD"],
    ["Location", [event.venue, event.city].filter(Boolean).join(", ")], ["Booth", event.booth],
    ["Ship to", event.shippingAddress], ["Shipping deadline", date(event.shippingDeadline)],
    ["Shipping", `${order.shippingCarrier === "ups" ? "UPS" : order.shippingCarrier === "fedex" ? "FedEx" : order.shippingCarrier} ${lastFour(order.shippingAccount)}`],
    ["Billing code", order.billingCode],
    ["Advanced Warehouse Address", sections.warehouseAddress], ["Payment Information", sections.payment],
    ["Additional labor requested", sections.labor],
    ...(summaryOnly ? [["Status", order.status], ["Tracking #", order.trackingNumber]] : []),
  ];
  return <Html lang="en"><Head /><Preview>{`Order #${order.orderNumber} ${summaryOnly ? "summary" : "confirmation"} for ${event.name}`}</Preview>
    <Body style={{ margin: 0, backgroundColor: "#ffffff", fontFamily: "Inter, Arial, sans-serif", color: "#111111" }}>
      <Container style={{ maxWidth: 600, padding: "32px 24px" }}>
        <Section style={{ backgroundColor: "#000000", borderRadius: 8, padding: "24px", marginBottom: 20, textAlign: "center" }}>
          <Img src={new URL(emailLogo.url, "https://helloheart.ortizandco.com").href} alt="Ortiz&Co." width={177} height={31} style={{ display: "block", maxWidth: "100%", margin: "0 auto" }} />
        </Section>
        <Heading style={{ fontSize: 22, margin: "0 0 16px" }}>Order #{order.orderNumber} {summaryOnly ? "summary" : "received"}</Heading>
        {summaryOnly ? <Text>{`Here is the latest summary of your order for ${event.name}.`}</Text> : <>
          <Text>Thank you for choosing Ortiz&amp;Co.! We appreciate your business and look forward to making your event a success. Our team will review your order and reach out should we have any questions or require additional information.</Text>
          <Text>Warm regards,<br />The Ortiz&amp;Co. Events Team</Text>
        </>}
        <Section>{rows.filter(([, value]) => value?.trim()).map(([label, value]) => <Text key={label} style={{ margin: "8px 0", fontSize: 14, whiteSpace: "pre-line" }}><strong>{label}: </strong>{value}</Text>)}</Section>
        <Heading as="h3" style={{ fontSize: 16 }}>Items ({order.items.reduce((total, item) => total + item.quantity, 0)})</Heading>
        {order.items.map((item, index) => <Text key={index} style={{ borderBottom: "1px solid #eeeeee", paddingBottom: 8 }}>{item.quantity} × {item.name}{item.category ? ` · ${item.category}` : ""}</Text>)}
        {sections.notes ? <Section><Heading as="h3" style={{ fontSize: 16 }}>Notes</Heading><Text style={{ whiteSpace: "pre-line" }}>{sections.notes}</Text></Section> : null}
        <Text style={{ fontSize: 12, color: "#6b7280", marginTop: 32 }}>Ortiz&amp;Co. Events · Submitted {date(order.createdAt)}</Text>
      </Container>
    </Body>
  </Html>;
}
