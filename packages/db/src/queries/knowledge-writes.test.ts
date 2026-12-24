import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPrismaClient } from "../client.ts";
import { skopjeDayStart } from "../skopje-day.ts";
import { deleteDeliveryZone, listDeliveryZones, saveDeliveryZone } from "./delivery-zones.ts";
import { deleteKbRule, listKbRules, saveKbRule } from "./kb-rules.ts";
import { getKnowledgeContext } from "./knowledge.ts";
import { createProduct } from "./products.ts";
import {
  deletePromotion,
  listPromotions,
  type PromotionInput,
  savePromotion,
} from "./promotions.ts";

// Each run creates its own two businesses and deletes them at the end (cascade).
const db = createPrismaClient();
const businessId = randomUUID();
const otherBusinessId = randomUUID();
let productId = "";
let otherProductId = "";

beforeAll(async () => {
  for (const id of [businessId, otherBusinessId]) {
    await db.business.create({ data: { id, name: "Тест бизнис", slug: `test-${id}` } });
  }
  const product = {
    name: "Букет божури",
    description: null,
    price: 900,
    stock: 4,
    aliases: ["bozuri"],
    variants: [],
  };
  productId = (await createProduct(businessId, db, product)).id;
  otherProductId = (await createProduct(otherBusinessId, db, product)).id;
});

beforeEach(async () => {
  await db.promotion.deleteMany({ where: { businessId } });
});

afterAll(async () => {
  await db.business.deleteMany({ where: { id: { in: [businessId, otherBusinessId] } } });
  await db.$disconnect();
});

describe("delivery zones", () => {
  it("adds, changes and deletes a zone that comments match", async () => {
    const zone = { city: "Штип", price: 180, deliveryTime: "следниот ден" };
    expect(await saveDeliveryZone(businessId, db, null, zone)).toBe("saved");
    const [saved] = await listDeliveryZones(businessId, db);
    expect(saved).toMatchObject(zone);

    await saveDeliveryZone(businessId, db, saved!.id, { ...zone, city: "Велес" });
    const context = await getKnowledgeContext(businessId, db, "do veles kolku e", new Date());
    expect(context.zones).toMatchObject([{ city: "Велес", mentioned: true }]);

    expect(await deleteDeliveryZone(businessId, db, saved!.id)).toBe(true);
    expect(await listDeliveryZones(businessId, db)).toEqual([]);
  });

  it("refuses the same city twice, in any spelling", async () => {
    const zone = { city: "Кочани", price: 100, deliveryTime: "истиот ден" };
    await saveDeliveryZone(businessId, db, null, zone);
    await saveDeliveryZone(businessId, db, null, { ...zone, city: "Берово" });
    expect(await saveDeliveryZone(businessId, db, null, { ...zone, city: "КОЧАНИ" })).toBe(
      "duplicate",
    );
    const berovo = (await listDeliveryZones(businessId, db)).find((z) => z.city === "Берово")!;
    expect(await saveDeliveryZone(businessId, db, berovo.id, zone)).toBe("duplicate");
    expect(await saveDeliveryZone(otherBusinessId, db, null, zone)).toBe("saved");
  });

  it("never touches a zone of another business", async () => {
    const zone = { city: "Гевгелија", price: 100, deliveryTime: "истиот ден" };
    await saveDeliveryZone(businessId, db, null, zone);
    const { id } = (await listDeliveryZones(businessId, db)).find((z) => z.city === zone.city)!;
    const changed = { ...zone, city: "Струга" };
    expect(await saveDeliveryZone(otherBusinessId, db, id, changed)).toBe("not_found");
    expect(await deleteDeliveryZone(otherBusinessId, db, id)).toBe(false);
    expect(await listDeliveryZones(businessId, db)).toContainEqual({ id, ...zone });
  });
});

describe("kb rules", () => {
  it("adds, changes and deletes rules that reach the AI context", async () => {
    await saveKbRule(businessId, db, null, { type: "faq", topic: "Работно време?", answer: "9" });
    await saveKbRule(businessId, db, null, { type: "never_auto", topic: "попуст", answer: null });
    const [faq, topic] = await listKbRules(businessId, db);
    await saveKbRule(businessId, db, faq!.id, {
      type: "faq",
      topic: "Работно време?",
      answer: "8",
    });

    const context = await getKnowledgeContext(businessId, db, "zdravo", new Date());
    expect(context.faq).toEqual([{ question: "Работно време?", answer: "8" }]);
    expect(context.neverAuto).toEqual(["попуст"]);

    expect(await deleteKbRule(otherBusinessId, db, topic!.id)).toBe(false);
    expect(
      await saveKbRule(otherBusinessId, db, topic!.id, {
        type: "never_auto",
        topic: "туѓо",
        answer: null,
      }),
    ).toBe(false);
    expect(await deleteKbRule(businessId, db, topic!.id)).toBe(true);
    expect((await listKbRules(businessId, db)).map((r) => r.id)).toEqual([faq!.id]);
  });
});

describe("promotions", () => {
  const promotion = (overrides: Partial<PromotionInput> = {}): PromotionInput => ({
    title: "Божури 10%",
    productId,
    discountPercent: 10,
    discountAmount: null,
    startsOn: "2026-12-01",
    endsOn: "2026-12-31",
    ...overrides,
  });
  const noon = (day: string) => new Date(`${day}T11:00:00Z`);
  const list = () => listPromotions(businessId, db, noon("2026-12-15"));
  const days = async () => (await list()).map((p) => [p.title, p.startsOn, p.endsOn]);

  it("is active from midnight on the first day to the end of the last day", async () => {
    await savePromotion(businessId, db, null, promotion());
    const activeAt = async (at: Date) =>
      (await getKnowledgeContext(businessId, db, "bozuri", at)).promotions.length === 1;
    const start = skopjeDayStart("2026-12-01").getTime();
    const end = skopjeDayStart("2027-01-01").getTime();
    expect([
      await activeAt(new Date(start - 1)),
      await activeAt(new Date(start)),
      await activeAt(new Date(end - 1)),
      await activeAt(new Date(end)),
    ]).toEqual([false, true, true, false]);
  });

  it("reports the status and the product name", async () => {
    await savePromotion(businessId, db, null, promotion());
    const status = async (day: string) =>
      (await listPromotions(businessId, db, noon(day))).map((p) => p.status);
    expect(await status("2026-11-30")).toEqual(["scheduled"]);
    expect(await status("2026-12-31")).toEqual(["active"]);
    expect(await status("2027-01-01")).toEqual(["ended"]);
    expect((await list())[0]).toMatchObject({ ...promotion(), productName: "Букет божури" });
  });

  it("returns the overlap and saves nothing until the owner confirms", async () => {
    await savePromotion(businessId, db, null, promotion());
    const next = promotion({ title: "Празници", startsOn: "2026-12-20", endsOn: "2027-01-10" });
    const result = await savePromotion(businessId, db, null, next);
    expect(result).toMatchObject({
      status: "overlap",
      overlaps: [
        {
          title: "Божури 10%",
          startsOn: "2026-12-01",
          endsOn: "2026-12-31",
          newEndsOn: "2026-12-19",
        },
      ],
    });
    expect(await days()).toHaveLength(1);

    const ids = result.status === "overlap" ? result.overlaps.map((o) => o.id) : [];
    expect(await savePromotion(businessId, db, null, next, ids)).toEqual({ status: "saved" });
    expect(await days()).toEqual([
      ["Празници", "2026-12-20", "2027-01-10"],
      ["Божури 10%", "2026-12-01", "2026-12-19"],
    ]);
  });

  it("deletes an overlapping promotion that does not start earlier", async () => {
    await savePromotion(businessId, db, null, promotion({ startsOn: "2026-12-10" }));
    const [old] = await list();
    const next = promotion({ title: "Нова", endsOn: "2026-12-10" });
    expect(await savePromotion(businessId, db, null, next)).toMatchObject({
      overlaps: [{ newEndsOn: null }],
    });
    await savePromotion(businessId, db, null, next, [old!.id]);
    expect(await days()).toEqual([["Нова", "2026-12-01", "2026-12-10"]]);
  });

  it("asks again when there is an overlap the owner has not confirmed", async () => {
    await savePromotion(businessId, db, null, promotion({ endsOn: "2026-12-10" }));
    const [seen] = await list();
    await savePromotion(
      businessId,
      db,
      null,
      promotion({ title: "Втора", startsOn: "2026-12-11" }),
    );
    const result = await savePromotion(businessId, db, null, promotion({ title: "Нова" }), [
      seen!.id,
    ]);
    expect(result.status === "overlap" && result.overlaps.length).toBe(2);
    expect(await days()).toHaveLength(2);
  });

  it("allows neighbouring days, another scope and changing itself", async () => {
    const saved = { status: "saved" };
    expect(await savePromotion(businessId, db, null, promotion({ endsOn: "2026-12-14" }))).toEqual(
      saved,
    );
    expect(
      await savePromotion(businessId, db, null, promotion({ startsOn: "2026-12-15" })),
    ).toEqual(saved);
    expect(await savePromotion(businessId, db, null, promotion({ productId: null }))).toEqual(
      saved,
    );
    const all = (await list()).find((p) => p.productId === null)!;
    const amount = promotion({ productId: null, discountPercent: null, discountAmount: 50 });
    expect(await savePromotion(businessId, db, all.id, amount)).toEqual(saved);
    expect(await list()).toContainEqual(expect.objectContaining({ id: all.id, ...amount }));
  });

  it("saves only one of two overlapping promotions sent at the same time", async () => {
    const results = await Promise.all(
      ["Прва", "Втора", "Трета"].map((title) =>
        savePromotion(businessId, db, null, promotion({ title })),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual(["overlap", "overlap", "saved"]);
  });

  it("never mixes businesses", async () => {
    expect(
      await savePromotion(businessId, db, null, promotion({ productId: otherProductId })),
    ).toEqual({ status: "unknown_product" });

    await savePromotion(businessId, db, null, promotion({ productId: null }));
    const [mine] = await list();
    const theirs = promotion({ productId: null, title: "Туѓа" });
    expect(await savePromotion(otherBusinessId, db, null, theirs)).toEqual({ status: "saved" });
    expect(await savePromotion(otherBusinessId, db, mine!.id, theirs, [mine!.id])).toEqual({
      status: "not_found",
    });
    expect(await deletePromotion(otherBusinessId, db, mine!.id)).toBe(false);
    expect(await list()).toEqual([mine]);
    expect(await deletePromotion(businessId, db, mine!.id)).toBe(true);
  });
});
