import { describe, expect, it } from "vitest";
import { isSensitiveNote, parseInventorySheet, planInventoryImport, type SheetTab } from "@/lib/inventory-sheet";

const header = ["Photo", "Subcategory", "Item Name", "Quantity", "Notes"];

describe("reading an event inventory sheet", () => {
  const tab: SheetTab = {
    name: "Banners",
    rows: [header, [null, "Pop-up", "Hello Heart Banner", 3, "Blue"], [], [null, "Table", "Table Throw", "2", null]],
    images: [
      { row: 1, media: 7 },
      { row: 2, media: 6 },
      { row: 3, media: 8 },
    ],
  };
  const { items } = parseInventorySheet([tab]);

  it("uses the tab name as the category", () => {
    expect(items.map((i) => i.category)).toEqual(["Banners", "Banners"]);
  });
  it("reads name, subcategory, quantity and notes", () => {
    expect(items[0]).toMatchObject({ name: "Hello Heart Banner", subcategory: "Pop-up", quantity: 3, notes: "Blue" });
    expect(items[1]?.quantity).toBe(2);
  });
  it("gives each product the first photo in its row or the row just above", () => {
    expect(items.map((i) => i.media)).toEqual([7, 8]);
  });
  it("skips tabs without an Item Name column", () => {
    expect(parseInventorySheet([{ name: "Info", rows: [["hello"]], images: [] }]).skippedTabs).toEqual(["Info"]);
  });
});

describe("planning the import", () => {
  const item = (category: string, name: string) => ({
    category, name, subcategory: null, quantity: 1, notes: null, media: null, sortOrder: 0,
  });
  it("updates matching products, adds new ones and takes missing ones off the event", () => {
    const plan = planInventoryImport(
      [
        { id: "1", category: "Banners", name: "Hello Heart Banner" },
        { id: "2", category: "Tech", name: "iPad" },
      ],
      [item("banners", " hello heart banner "), item("Tech", "Monitor")],
    );
    expect(plan.update.map((u) => u.id)).toEqual(["1"]);
    expect(plan.create.map((c) => c.name)).toEqual(["Monitor"]);
    expect(plan.remove).toEqual(["2"]);
  });
});

describe("sensitive notes", () => {
  it("keeps serials and passcodes admin-only", () => {
    expect(isSensitiveNote("Serial: C02XK1")).toBe(true);
    expect(isSensitiveNote("Passcode 1234")).toBe(true);
    expect(isSensitiveNote("Comes with a carrying case")).toBe(false);
  });
});
