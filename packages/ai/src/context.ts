import type { KnowledgeContext } from "@leadbuddy/db";

type Promotion = KnowledgeContext["promotions"][number];

function discounted(price: number, promo: Promotion | undefined): number | null {
  if (!promo) return null;
  if (promo.discountPercent !== null)
    return Math.round((price * (100 - promo.discountPercent)) / 100);
  if (promo.discountAmount !== null) return Math.max(0, price - promo.discountAmount);
  return null;
}

/**
 * The business facts sent to the model, with every final price already calculated, so the
 * model never has to do arithmetic and every number it may use is in the context.
 */
export function toPromptContext(k: KnowledgeContext) {
  const promoFor = (productId: string) =>
    k.promotions.find((p) => p.productId === productId) ??
    k.promotions.find((p) => p.productId === null);

  return {
    business: k.business.name,
    tone:
      k.business.tone === "formal"
        ? "formal, address the buyer with Вие"
        : "informal, address the buyer with ти",
    products: k.products.map((p) => {
      const promo = promoFor(p.id);
      return {
        id: p.id,
        name: p.name,
        description: p.description,
        price: p.price,
        price_with_promotion: discounted(p.price, promo),
        promotion: promo?.title ?? null,
        in_stock: p.stock > 0,
        variants: p.variants.map((v) => ({
          attribute: v.attribute,
          value: v.value,
          price: p.price + v.priceDelta,
          price_with_promotion: discounted(p.price + v.priceDelta, promo),
          in_stock: (v.stock ?? p.stock) > 0,
        })),
      };
    }),
    delivery_zones: k.zones.map((z) => ({
      city: z.city,
      price: z.price,
      delivery_time: z.deliveryTime,
      mentioned_in_comment: z.mentioned,
    })),
    faq: k.faq,
    never_auto_topics: k.neverAuto,
  };
}

export type PromptContext = ReturnType<typeof toPromptContext>;
