import { queryOptions } from "@tanstack/react-query";
import { readShopPass } from "@/lib/shop-pass";
import { getShopAccess, getShopCatalog, getShopEvent } from "@/lib/shop.functions";

export const shopCatalogQuery = (clientId: string) =>
  queryOptions({
    queryKey: ["shop", "catalog", clientId],
    queryFn: () => getShopCatalog({ data: { clientId, pass: readShopPass(clientId) } }),
    staleTime: 60_000,
  });

export const shopEventQuery = (clientId: string, eventId: string) =>
  queryOptions({
    queryKey: ["shop", "event", eventId],
    queryFn: () => getShopEvent({ data: { eventId, pass: readShopPass(clientId) } }),
    staleTime: 60_000,
  });

export const shopAccessQuery = (clientId: string) =>
  queryOptions({
    queryKey: ["shop", "access", clientId],
    queryFn: () => getShopAccess({ data: { clientId, pass: readShopPass(clientId) } }),
    staleTime: 0,
  });
