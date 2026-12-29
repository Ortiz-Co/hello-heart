export type WarehouseAddress = {
  street: string;
  line2: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
};

export const emptyWarehouseAddress: WarehouseAddress = {
  street: "", line2: "", city: "", region: "", postalCode: "", country: "",
};

export const REQUIRED_WAREHOUSE_FIELDS: (keyof WarehouseAddress)[] = ["street", "city", "region", "postalCode", "country"];

export function isWarehouseAddressComplete(address: WarehouseAddress): boolean {
  return REQUIRED_WAREHOUSE_FIELDS.every((field) => address[field].trim().length > 0);
}

export function warehouseAddressNotes(address: WarehouseAddress, notes = ""): string {
  const locality = [address.city, address.region, address.postalCode]
    .map((part) => part.trim()).filter(Boolean).join(", ");
  const lines = [address.street.trim(), address.line2.trim(), locality, address.country.trim()].filter(Boolean);
  return [lines.length ? `Advanced Warehouse Address\n${lines.join("\n")}` : "", notes.trim() ? `Notes\n${notes.trim()}` : ""].filter(Boolean).join("\n\n");
}