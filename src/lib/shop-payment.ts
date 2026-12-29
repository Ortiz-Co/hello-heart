export type PaymentMember = { name: string; credit_card_last4: string | null };

export function paymentMemberLabel(member: PaymentMember): string {
  return `${member.name} — ${member.credit_card_last4 ? `card ending ${member.credit_card_last4}` : "No card on file"}`;
}

export function appendPaymentNotes(notes: string, member: PaymentMember | null): string {
  return [notes, member ? `Payment\n${paymentMemberLabel(member)}` : ""].filter(Boolean).join("\n\n");
}

export function orderPaymentReference(notes: string | null): string | null {
  // Payment is appended as the final section when the order is submitted.
  const match = notes?.match(/(?:^|\n\n)Payment\r?\n([^\r\n]+)\s*$/);
  return match?.[1]?.trim() || null;
}