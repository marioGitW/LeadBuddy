import type { PrismaClient } from "../generated/prisma/client.ts";
import { skopjeDay, skopjeDayStart } from "../skopje-day.ts";

// Promotions run for whole days in Skopje (PRD.md AC-S4). `startsOn` and `endsOn` are the
// first and the last day. In the database `ends_at` is the midnight after the last day.

export type PromotionInput = {
  title: string;
  /** Null means all products. */
  productId: string | null;
  /** Exactly one of the two discounts is set. */
  discountPercent: number | null;
  discountAmount: number | null;
  startsOn: string;
  endsOn: string;
};

export type PromotionDetails = PromotionInput & {
  id: string;
  productName: string | null;
  status: "scheduled" | "active" | "ended";
};

/** A saved promotion in the way of a new one, and what switching to the new one does to it. */
export type PromotionOverlap = {
  id: string;
  title: string;
  startsOn: string;
  endsOn: string;
  /** The new last day, or null when the promotion would be deleted. */
  newEndsOn: string | null;
};

export type SavePromotionResult =
  | { status: "saved" | "not_found" | "unknown_product" }
  | { status: "overlap"; overlaps: PromotionOverlap[] };

const lastDay = (endsAt: Date) => skopjeDay(new Date(endsAt.getTime() - 1));

/** All promotions of one business, the ones that end last first. */
export async function listPromotions(
  businessId: string,
  db: PrismaClient,
  now: Date,
): Promise<PromotionDetails[]> {
  const promotions = await db.promotion.findMany({
    where: { businessId },
    include: { product: { select: { name: true } } },
    orderBy: [{ endsAt: "desc" }, { id: "desc" }],
  });
  return promotions.map((p) => ({
    id: p.id,
    title: p.title,
    productId: p.productId,
    productName: p.product?.name ?? null,
    discountPercent: p.discountPercent,
    discountAmount: p.discountAmount,
    startsOn: skopjeDay(p.startsAt),
    endsOn: lastDay(p.endsAt),
    status: p.startsAt > now ? "scheduled" : p.endsAt > now ? "active" : "ended",
  }));
}

/**
 * Adds a promotion, or changes the one with `promotionId`.
 *
 * Two promotions for the same product, or two for all products, never run on the same day,
 * so there is always one price. When the new one overlaps others, nothing is saved and they
 * are returned. The owner then confirms the switch, and the call is repeated with their IDs
 * in `replaceIds`: a promotion that starts earlier ends the day before the new one, any
 * other is deleted. An overlap the owner has not seen is returned again.
 */
export async function savePromotion(
  businessId: string,
  db: PrismaClient,
  promotionId: string | null,
  input: PromotionInput,
  replaceIds: readonly string[] = [],
): Promise<SavePromotionResult> {
  const { title, productId, discountPercent, discountAmount } = input;
  const startsAt = skopjeDayStart(input.startsOn);
  const endsAt = skopjeDayStart(input.endsOn, 1);

  return db.$transaction(async (tx): Promise<SavePromotionResult> => {
    // One promotion change at a time per business, so two cannot both miss each other.
    await tx.$queryRaw`
      SELECT id FROM businesses WHERE id = ${businessId}::uuid FOR NO KEY UPDATE`;

    if (promotionId !== null) {
      const existing = await tx.promotion.count({ where: { id: promotionId, businessId } });
      if (existing === 0) return { status: "not_found" };
    }
    if (productId !== null) {
      const owned = await tx.product.count({ where: { id: productId, businessId } });
      if (owned === 0) return { status: "unknown_product" };
    }

    const overlapping = await tx.promotion.findMany({
      where: {
        businessId,
        productId,
        startsAt: { lt: endsAt },
        endsAt: { gt: startsAt },
        ...(promotionId === null ? {} : { id: { not: promotionId } }),
      },
      orderBy: { startsAt: "asc" },
    });
    if (overlapping.some((p) => !replaceIds.includes(p.id))) {
      return {
        status: "overlap",
        overlaps: overlapping.map((p) => ({
          id: p.id,
          title: p.title,
          startsOn: skopjeDay(p.startsAt),
          endsOn: lastDay(p.endsAt),
          newEndsOn: p.startsAt < startsAt ? lastDay(startsAt) : null,
        })),
      };
    }
    for (const old of overlapping) {
      if (old.startsAt < startsAt) {
        await tx.promotion.update({
          where: { id: old.id, businessId },
          data: { endsAt: startsAt },
        });
      } else {
        await tx.promotion.delete({ where: { id: old.id, businessId } });
      }
    }

    const data = { title, productId, discountPercent, discountAmount, startsAt, endsAt };
    if (promotionId === null) {
      await tx.promotion.create({ data: { businessId, ...data } });
    } else {
      await tx.promotion.update({ where: { id: promotionId, businessId }, data });
    }
    return { status: "saved" };
  });
}

export async function deletePromotion(
  businessId: string,
  db: PrismaClient,
  promotionId: string,
): Promise<boolean> {
  const deleted = await db.promotion.deleteMany({ where: { id: promotionId, businessId } });
  return deleted.count > 0;
}
