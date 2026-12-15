import type { PrismaClient } from "../generated/prisma/client.ts";
import { normalizeText } from "../normalize.ts";

// Matching is word by word with pg_trgm (TECH.md section 5.4): each word of the text is
// compared with each alias word, so "buketot" still finds "buket" and "ruzi" finds "ruzi".
// Words shorter than 3 letters ("so", "do") are ignored.
const MIN_WORD_SIMILARITY = 0.45;

/** Products whose name or aliases appear in the text, best first. Archived ones never match. */
export async function matchProducts(
  businessId: string,
  db: PrismaClient,
  text: string,
  limit = 5,
): Promise<{ id: string; score: number }[]> {
  const normalized = normalizeText(text);
  if (!normalized) return [];
  return db.$queryRaw<{ id: string; score: number }[]>`
    WITH words AS (
      SELECT DISTINCT w FROM regexp_split_to_table(${normalized}, ' ') AS w WHERE length(w) >= 3
    )
    SELECT p.id, SUM(m.best)::float8 AS score
    FROM products p
    CROSS JOIN LATERAL (
      SELECT words.w, MAX(similarity(words.w, a)) AS best
      FROM words, regexp_split_to_table(p.aliases_normalized, ' ') AS a
      WHERE length(a) >= 3
      GROUP BY words.w
    ) m
    WHERE p.business_id = ${businessId}::uuid
      AND p.archived_at IS NULL
      AND m.best >= ${MIN_WORD_SIMILARITY}
    GROUP BY p.id
    ORDER BY score DESC
    LIMIT ${limit}`;
}

/** Delivery zones whose city appears in the text, in Cyrillic or Latin. */
export async function matchDeliveryZones(
  businessId: string,
  db: PrismaClient,
  text: string,
): Promise<{ id: string }[]> {
  const normalized = normalizeText(text);
  if (!normalized) return [];
  return db.$queryRaw<{ id: string }[]>`
    SELECT z.id
    FROM delivery_zones z
    CROSS JOIN LATERAL (
      SELECT MAX(similarity(w, z.city_normalized)) AS best
      FROM regexp_split_to_table(${normalized}, ' ') AS w
      WHERE length(w) >= 3
    ) m
    WHERE z.business_id = ${businessId}::uuid AND m.best >= 0.5
    ORDER BY m.best DESC`;
}

/** Everything the AI may use for one comment: matched products, zones, promotions, rules. */
export async function getKnowledgeContext(
  businessId: string,
  db: PrismaClient,
  text: string,
  now: Date,
) {
  const [productMatches, zoneMatches] = await Promise.all([
    matchProducts(businessId, db, text),
    matchDeliveryZones(businessId, db, text),
  ]);
  const productIds = productMatches.map((p) => p.id);

  const [business, products, zones, promotions, rules] = await Promise.all([
    db.business.findUniqueOrThrow({
      where: { id: businessId },
      select: { name: true, tone: true },
    }),
    db.product.findMany({
      where: { businessId, id: { in: productIds }, archivedAt: null },
      select: {
        id: true,
        name: true,
        description: true,
        price: true,
        stock: true,
        variants: { select: { attribute: true, value: true, priceDelta: true, stock: true } },
      },
    }),
    // All zones are few, and the AI must know which cities are not delivered to.
    db.deliveryZone.findMany({
      where: { businessId },
      select: { id: true, city: true, price: true, deliveryTime: true },
      orderBy: { city: "asc" },
    }),
    db.promotion.findMany({
      where: { businessId, startsAt: { lte: now }, endsAt: { gt: now } },
      select: {
        title: true,
        productId: true,
        discountPercent: true,
        discountAmount: true,
        endsAt: true,
      },
    }),
    db.kbRule.findMany({
      where: { businessId },
      select: { type: true, topic: true, answer: true },
    }),
  ]);

  const order = new Map(productIds.map((id, i) => [id, i]));
  products.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  const matchedZoneIds = new Set(zoneMatches.map((z) => z.id));

  return {
    business,
    products,
    zones: zones.map((z) => ({ ...z, mentioned: matchedZoneIds.has(z.id) })),
    promotions,
    faq: rules
      .filter((r) => r.type === "faq")
      .map((r) => ({ question: r.topic, answer: r.answer })),
    neverAuto: rules.filter((r) => r.type === "never_auto").map((r) => r.topic),
  };
}

export type KnowledgeContext = Awaited<ReturnType<typeof getKnowledgeContext>>;
