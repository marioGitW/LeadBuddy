// Prices of orders and of AI replies (PRD.md AC-O6). Both use this file, so a buyer pays what
// the reply said. It must not import the database, because the order page shows prices too.

/** The part of a promotion that changes the price. Exactly one of the discounts is set. */
export type Discount = {
  /** Null means all products. */
  productId: string | null;
  discountPercent: number | null;
  discountAmount: number | null;
};

/** The promotion for this product. One for the product wins over one for all (AC-S9). */
export function promotionFor<T extends Discount>(
  productId: string,
  promotions: readonly T[],
): T | undefined {
  return promotions.find((p) => p.productId === productId) ?? promotions.find((p) => !p.productId);
}

/** The price of one piece with the promotion, never below 0. */
export function discountedPrice(price: number, promotion: Discount | undefined): number {
  if (!promotion) return price;
  if (promotion.discountPercent !== null) {
    return Math.round((price * (100 - promotion.discountPercent)) / 100);
  }
  return Math.max(0, price - (promotion.discountAmount ?? 0));
}

export type PricedLine = {
  productId: string;
  /** One piece with its variant, without the promotion. */
  unitPrice: number;
  quantity: number;
};

/** The discount is counted for each piece. Delivery is paid once and is never discounted. */
export function calculateOrder<T extends PricedLine>(
  lines: readonly T[],
  promotions: readonly Discount[],
  deliveryPrice: number,
) {
  let subtotal = 0;
  let discount = 0;
  const priced = lines.map((line) => {
    const lineTotal = line.unitPrice * line.quantity;
    const pieceWithPromotion = discountedPrice(
      line.unitPrice,
      promotionFor(line.productId, promotions),
    );
    subtotal += lineTotal;
    discount += lineTotal - pieceWithPromotion * line.quantity;
    return { ...line, lineTotal };
  });
  return {
    lines: priced,
    subtotal,
    discount,
    deliveryPrice,
    total: subtotal - discount + deliveryPrice,
  };
}
