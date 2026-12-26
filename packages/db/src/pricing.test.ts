import { describe, expect, it } from "vitest";
import { calculateOrder, type Discount, discountedPrice, promotionFor } from "./pricing.ts";

const percent = (productId: string | null, discountPercent: number): Discount => ({
  productId,
  discountPercent,
  discountAmount: null,
});
const amount = (productId: string | null, discountAmount: number): Discount => ({
  productId,
  discountPercent: null,
  discountAmount,
});

describe("price of one piece", () => {
  it("takes off a percent, rounded to whole денари, or an amount", () => {
    expect(discountedPrice(1080, undefined)).toBe(1080);
    expect(discountedPrice(1080, percent(null, 10))).toBe(972);
    expect(discountedPrice(999, percent(null, 15))).toBe(849);
    expect(discountedPrice(1080, percent(null, 100))).toBe(0);
    expect(discountedPrice(1080, amount(null, 100))).toBe(980);
    expect(discountedPrice(50, amount(null, 100))).toBe(0);
  });

  it("uses the promotion for the product before the one for all products", () => {
    const all = percent(null, 50);
    const roses = percent("roses", 10);
    expect(promotionFor("roses", [all, roses])).toBe(roses);
    expect(promotionFor("tulips", [all, roses])).toBe(all);
    expect(promotionFor("tulips", [roses])).toBeUndefined();
  });
});

describe("price of an order", () => {
  it("counts a fixed discount for each piece and delivery once", () => {
    const order = calculateOrder(
      [
        { productId: "roses", unitPrice: 1080, quantity: 2 },
        { productId: "bear", unitPrice: 650, quantity: 1 },
      ],
      [amount("roses", 100)],
      150,
    );
    expect(order).toMatchObject({
      subtotal: 2810,
      discount: 200,
      deliveryPrice: 150,
      total: 2760,
    });
    expect(order.lines.map((l) => l.lineTotal)).toEqual([2160, 650]);
  });

  it("charges the pieces exactly at the price the AI replies with", () => {
    const promotion = percent(null, 15);
    const order = calculateOrder([{ productId: "x", unitPrice: 999, quantity: 3 }], [promotion], 0);
    expect(order.total).toBe(3 * discountedPrice(999, promotion));
  });

  it("does not discount delivery", () => {
    const order = calculateOrder(
      [{ productId: "x", unitPrice: 100, quantity: 1 }],
      [percent(null, 100)],
      150,
    );
    expect(order.total).toBe(150);
  });
});
