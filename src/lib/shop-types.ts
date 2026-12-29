// Shapes returned by the public shop. Only fields that are safe for anyone to see.
export type ShopClient = { id: string; name: string };

/** Whether this browser may open a company's shop (it has no code, or the code was entered). */
export type ShopAccess = { name: string; logo_url: string | null; unlocked: boolean };

export type ShopEventSummary = {
  id: string;
  name: string;
  start_date: string | null;
  date_label: string | null;
  end_date: string | null;
  city: string | null;
  venue: string | null;
  booth: string | null;
  shipping_deadline: string | null;
  delivery_date: string | null;
  warehouse_delivery_date: string | null;
};

/** Every event offers all of the client's visible products. */
export type ShopCatalogEvent = ShopEventSummary;

export type ShopCatalog = {
  client: ShopClient;
  team: { id: string; name: string; title: string | null; credit_card_last4: string | null }[];
  billing_codes: { id: string; code: string; description: string | null }[];
  carriers: { id: "fedex" | "ups"; label: string; account_hint: string }[];
  events: ShopCatalogEvent[];
  items: ShopItem[];
};

export type ShopItem = {
  id: string;
  name: string;
  category: string;
  subcategory: string | null;
  description: string | null;
  quantity: number;
  image: string | null;
};

export type ShopEvent = {
  event: ShopEventSummary & {
    client_id: string;
    shipping_address: string | null;
    instructions: string | null;
  };
  documents: { id: string; name: string; kind: string; url: string | null }[];
  items: ShopItem[];
};
