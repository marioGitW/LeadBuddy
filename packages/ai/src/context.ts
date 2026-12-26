import { discountedPrice, type KnowledgeContext, promotionFor } from "@leadbuddy/db";

/**
 * The business facts sent to the model, with every final price already calculated, so the
 * model never has to do arithmetic and every number it may use is in the context.
 */
export function toPromptContext(k: KnowledgeContext) {
  return {
    business: k.business.name,
    tone:
      k.business.tone === "formal"
        ? "formal, address the buyer with Вие"
        : "informal, address the buyer with ти",
    products: k.products.map((p) => {
      const promo = promotionFor(p.id, k.promotions);
      return {
        id: p.id,
        name: p.name,
        description: p.description,
        price: p.price,
        price_with_promotion: promo ? discountedPrice(p.price, promo) : null,
        promotion: promo?.title ?? null,
        in_stock: p.stock > 0,
        variants: p.variants.map((v) => ({
          attribute: v.attribute,
          value: v.value,
          price: p.price + v.priceDelta,
          price_with_promotion: promo ? discountedPrice(p.price + v.priceDelta, promo) : null,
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
