import type { PrismaClient } from "../generated/prisma/client.ts";
import { calculateOrder } from "../pricing.ts";
import { lockLeads } from "./leads.ts";

/** The business behind an order page. It is found by its address, before any other query. */
export function findBusinessBySlug(
  db: PrismaClient,
  slug: string,
): Promise<{ id: string; name: string } | null> {
  return db.business.findUnique({ where: { slug }, select: { id: true, name: true } });
}

/** What the order page shows. Exact stock numbers stay private. */
export async function getOrderPage(businessId: string, db: PrismaClient, now: Date) {
  const [products, zones, promotions] = await Promise.all([
    db.product.findMany({
      where: { businessId, archivedAt: null },
      select: {
        id: true,
        name: true,
        description: true,
        price: true,
        stock: true,
        variants: {
          select: { id: true, value: true, priceDelta: true, stock: true },
          orderBy: { id: "asc" },
        },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    }),
    db.deliveryZone.findMany({
      where: { businessId },
      select: { id: true, city: true, price: true, deliveryTime: true },
      orderBy: { city: "asc" },
    }),
    db.promotion.findMany({
      where: { businessId, startsAt: { lte: now }, endsAt: { gt: now } },
      select: { title: true, productId: true, discountPercent: true, discountAmount: true },
    }),
  ]);
  return {
    products: products.map(({ variants, price, stock, ...product }) => ({
      ...product,
      /** What can be bought: every variant, or the product itself when it has none. */
      options:
        variants.length === 0
          ? [{ variantId: null, value: null, price, inStock: stock > 0 }]
          : variants.map((v) => ({
              variantId: v.id,
              value: v.value,
              price: price + v.priceDelta,
              inStock: (v.stock ?? stock) > 0,
            })),
    })),
    zones,
    promotions,
  };
}

export type OrderPageData = Awaited<ReturnType<typeof getOrderPage>>;

/** What a buyer sends from the order page. Prices are not in it on purpose (PRD.md AC-O6). */
export type OrderPageInput = {
  items: { productId: string; variantId: string | null; quantity: number }[];
  deliveryZoneId: string;
  customerName: string;
  phone: string;
  address: string;
  /** Lowercase, without "@". */
  igUsername: string;
};

export type OrderItemProblem =
  /** Archived, deleted, or of another business. */
  | { reason: "unavailable" }
  | { reason: "variant_required" }
  | { reason: "not_enough_stock"; available: number };

export type OrderPageResult =
  | {
      status: "created";
      orderId: string;
      subtotal: number;
      discount: number;
      deliveryPrice: number;
      total: number;
    }
  | { status: "unknown_zone" }
  /** The key is the position in `items`. */
  | { status: "wrong_items"; problems: Map<number, OrderItemProblem> };

/**
 * Stores an order from the public order page. Prices, the promotion and the delivery price
 * come from the knowledge base. The order gets the lead with the same username, or a new one
 * (AC-O7), and the post of the lead's first comment (AC-O8). Stock is checked, not reduced.
 */
export async function createOrderFromPage(
  businessId: string,
  db: PrismaClient,
  input: OrderPageInput,
  now: Date,
): Promise<OrderPageResult> {
  return db.$transaction(async (tx): Promise<OrderPageResult> => {
    const zone = await tx.deliveryZone.findFirst({
      where: { id: input.deliveryZoneId, businessId },
      select: { id: true, city: true, price: true },
    });
    if (!zone) return { status: "unknown_zone" };

    const products = await tx.product.findMany({
      where: { businessId, archivedAt: null, id: { in: input.items.map((i) => i.productId) } },
      select: {
        id: true,
        name: true,
        price: true,
        stock: true,
        variants: { select: { id: true, value: true, priceDelta: true, stock: true } },
      },
    });

    const problems = new Map<number, OrderItemProblem>();
    // Variants without their own stock share the stock of the product.
    const wanted = new Map<string, number>();
    const lines = input.items.flatMap(({ productId, variantId, quantity }, index) => {
      const product = products.find((p) => p.id === productId);
      const variant = product?.variants.find((v) => v.id === variantId);
      if (!product || (variantId !== null && !variant)) {
        problems.set(index, { reason: "unavailable" });
        return [];
      }
      if (!variant && product.variants.length > 0) {
        problems.set(index, { reason: "variant_required" });
        return [];
      }
      const hasOwnStock = variant && variant.stock !== null;
      const stockId = hasOwnStock ? variant.id : product.id;
      const available = hasOwnStock ? variant.stock! : product.stock;
      const total = (wanted.get(stockId) ?? 0) + quantity;
      wanted.set(stockId, total);
      if (total > available) problems.set(index, { reason: "not_enough_stock", available });
      return [
        {
          productId,
          variantId: variant?.id ?? null,
          productName: product.name,
          variantValue: variant?.value ?? null,
          unitPrice: product.price + (variant?.priceDelta ?? 0),
          quantity,
        },
      ];
    });
    if (problems.size > 0) return { status: "wrong_items", problems };

    const promotions = await tx.promotion.findMany({
      where: { businessId, startsAt: { lte: now }, endsAt: { gt: now } },
      select: { productId: true, discountPercent: true, discountAmount: true },
    });
    const { lines: items, ...prices } = calculateOrder(lines, promotions, zone.price);

    await lockLeads(businessId, tx);
    const { igUsername } = input;
    const known = await tx.lead.findFirst({
      where: { businessId, username: igUsername },
      // A lead from a comment knows the post, so it is used before one from the order page.
      orderBy: [{ igScopedUserId: { sort: "asc", nulls: "last" } }, { id: "asc" }],
      select: { id: true },
    });
    const select = { id: true, firstPostId: true } as const;
    const lead = known
      ? await tx.lead.update({
          where: { id: known.id, businessId },
          data: { status: "ordered" },
          select,
        })
      : await tx.lead.create({
          data: { businessId, username: igUsername, status: "ordered" },
          select,
        });

    const order = await tx.order.create({
      data: {
        businessId,
        leadId: lead.id,
        postId: lead.firstPostId,
        source: "order_page",
        customerName: input.customerName,
        phone: input.phone,
        city: zone.city,
        address: input.address,
        igUsername,
        deliveryZoneId: zone.id,
        ...prices,
      },
      select: { id: true },
    });
    await tx.orderItem.createMany({
      data: items.map((item) => ({ businessId, orderId: order.id, ...item })),
    });
    return { status: "created", orderId: order.id, ...prices };
  });
}
