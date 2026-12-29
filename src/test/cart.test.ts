import { describe, expect, it } from "vitest";
import { cartCount, cartToLines, clampQuantity, itemsNotOffered, itemsOverStock, restoreCart } from "@/lib/cart";

describe("order quantities", () => {
  it("never lets a quantity go above what is on hand", () => {
    expect(clampQuantity(12, 5)).toBe(5);
  });

  it("allows nothing to be ordered when an item has none on hand", () => {
    expect(clampQuantity(3, 0)).toBe(0);
  });

  it("treats negative or blank quantities as zero", () => {
    expect(clampQuantity(-2, 10)).toBe(0);
    expect(clampQuantity(Number.NaN, 10)).toBe(0);
  });

  it("only sends items with a quantity of at least 1", () => {
    expect(cartToLines({ a: 2, b: 0, c: 1 })).toEqual([
      { itemId: "a", quantity: 2 },
      { itemId: "c", quantity: 1 },
    ]);
    expect(cartCount({ a: 2, b: 0, c: 1 })).toBe(3);
  });

  it("flags cart items that are no longer among the client's products", () => {
    const lines = [
      { itemId: "a", quantity: 1 },
      { itemId: "b", quantity: 2 },
    ];
    expect(itemsNotOffered(lines, ["a"])).toEqual(["b"]);
  });

  it("refuses every item when the client has no products", () => {
    expect(itemsNotOffered([{ itemId: "a", quantity: 1 }], null)).toEqual(["a"]);
    expect(itemsNotOffered([{ itemId: "a", quantity: 1 }], [])).toEqual(["a"]);
  });
});

describe("saved carts", () => {
  const items = [
    { id: "a", quantity: 5 },
    { id: "b", quantity: 2 },
  ];
  it("brings back what the person had picked", () => {
    expect(restoreCart({ a: 3, b: 1 }, items)).toEqual({ a: 3, b: 1 });
  });
  it("drops products no longer in the shop", () => {
    expect(restoreCart({ a: 1, gone: 4 }, items)).toEqual({ a: 1 });
  });
  it("lowers quantities to what is on hand now", () => {
    expect(restoreCart({ b: 9 }, items)).toEqual({ b: 2 });
  });
  it("starts empty when nothing was saved", () => {
    expect(restoreCart(null, items)).toEqual({});
  });
});

describe("stock left after other orders", () => {
  const items = [
    { id: "a", quantity: 2 },
    { id: "b", quantity: 0 },
    { id: "c", quantity: 5 },
  ];

  it("flags a line asking for more than is left", () => {
    expect(itemsOverStock([{ itemId: "a", quantity: 3 }], items)).toEqual(["a"]);
  });

  it("flags a line for a product that is now out of stock", () => {
    expect(itemsOverStock([{ itemId: "b", quantity: 1 }], items)).toEqual(["b"]);
  });

  it("allows ordering exactly what is left", () => {
    expect(itemsOverStock([{ itemId: "a", quantity: 2 }, { itemId: "c", quantity: 1 }], items)).toEqual([]);
  });
});
