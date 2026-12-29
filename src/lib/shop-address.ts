import { z } from "zod";

// Public address aliases only; access and all stored data remain keyed by UUID.
const shops = [
  { id: "11111111-1111-4111-8111-111111111111", slug: "hello-heart" },
  { id: "22222222-2222-4222-8222-222222222222", slug: "hello-heart-cr" },
] as const;

export function shopClientId(address: string): string | null {
  const shop = shops.find((s) => s.slug === address);
  if (shop) return shop.id;
  return z.string().uuid().safeParse(address).success ? address : null;
}

export function shopAddress(clientId: string): string {
  return shops.find((s) => s.id === clientId)?.slug ?? clientId;
}