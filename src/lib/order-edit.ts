import { z } from "zod";

export const orderEditSchema = z.object({
  details: z.object({
    team_member_name: z.string().trim().min(1).max(200),
    team_member_email: z.union([z.literal(""), z.email().max(320)]),
    billing_code: z.string().max(500),
    shipping_carrier: z.enum(["fedex", "ups"]),
    shipping_account: z.string().trim().min(1).max(200),
    notes: z.string().max(4000),
  }),
  lines: z.array(z.object({
    line_id: z.string().uuid().nullable(),
    item_id: z.string().uuid().nullable(),
    quantity: z.number().int().min(1).max(100000),
  })).min(1).max(500),
});

export type OrderEdit = z.infer<typeof orderEditSchema>;

export function editableStock(onHand: number, alreadyOrdered: number, cancelled: boolean): number {
  return cancelled ? 100000 : onHand + alreadyOrdered;
}