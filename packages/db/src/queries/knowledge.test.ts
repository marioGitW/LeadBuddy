import { afterAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "../client.ts";
import { BUSINESS_ID, seedId } from "../seed-data.ts";
import { getKnowledgeContext, matchDeliveryZones, matchProducts } from "./knowledge.ts";

// Runs against the seeded demo business (`pnpm db:seed`).
const db = createPrismaClient();
afterAll(() => db.$disconnect());

describe("knowledge matching", () => {
  it("matches the PRD example comment in Latin script", async () => {
    const products = await matchProducts(
      BUSINESS_ID,
      db,
      "kolku cini buketot so crveni ruzi do kumanovo?",
    );
    expect(products[0]?.id).toBe(seedId("product", 1));
    const zones = await matchDeliveryZones(BUSINESS_ID, db, "kolku cini buketot do kumanovo?");
    expect(zones.map((z) => z.id)).toEqual([seedId("zone", 2)]);
  });

  it("matches Cyrillic and Latin the same way", async () => {
    const cyrillic = await matchProducts(BUSINESS_ID, db, "Колку чини орхидејата?");
    const latin = await matchProducts(BUSINESS_ID, db, "kolku chini orhidejata?");
    expect(cyrillic[0]?.id).toBe(seedId("product", 6));
    expect(latin[0]?.id).toBe(seedId("product", 6));
  });

  it("finds nothing for another business", async () => {
    const products = await matchProducts(seedId("business", 999), db, "buket rozi");
    expect(products).toEqual([]);
  });

  it("builds the context with active promotions and rules", async () => {
    const context = await getKnowledgeContext(BUSINESS_ID, db, "tulipani do skopje", new Date());
    expect(context.products[0]?.name).toBe("Букет тулипани");
    expect(context.promotions).toHaveLength(1);
    expect(context.zones.find((z) => z.city === "Скопје")?.mentioned).toBe(true);
    expect(context.neverAuto).toEqual(expect.arrayContaining(["рекламации", "враќање"]));
  });
});
