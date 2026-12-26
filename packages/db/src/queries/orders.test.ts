import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "../client.ts";
import { createOrderFromPage, getOrderPage, type OrderPageInput } from "./orders.ts";

const db = createPrismaClient();
const now = new Date("2026-12-26T12:00:00Z");
const DAY = 86400_000;

async function newBusiness() {
  const id = randomUUID();
  const { products, deliveryZones, posts } = await db.business.create({
    data: {
      id,
      name: "Тест бизнис",
      slug: `test-${id}`,
      products: {
        create: [
          { name: "Мече", price: 650, stock: 3 },
          { name: "Стар производ", price: 100, stock: 5, archivedAt: now },
        ],
      },
      deliveryZones: {
        create: { city: "Куманово", cityNormalized: "kumanovo", price: 150, deliveryTime: "утре" },
      },
      posts: { create: { caption: "Објава", status: "published" } },
    },
    include: { products: true, deliveryZones: true, posts: true },
  });
  const roses = await db.product.create({
    data: {
      businessId: id,
      name: "Букет",
      price: 1000,
      stock: 4,
      variants: {
        create: [
          { businessId: id, attribute: "color", value: "црвени" },
          { businessId: id, attribute: "color", value: "бели" },
          { businessId: id, attribute: "size", value: "голем", priceDelta: 600, stock: 1 },
        ],
      },
    },
    include: { variants: true },
  });
  return {
    id,
    bear: products.find((p) => p.name === "Мече")!.id,
    archived: products.find((p) => p.name === "Стар производ")!.id,
    roses: roses.id,
    variant: (value: string) => roses.variants.find((v) => v.value === value)!.id,
    zone: deliveryZones[0]!.id,
    post: posts[0]!.id,
  };
}
type Business = Awaited<ReturnType<typeof newBusiness>>;

let shop: Business;
let other: Business;

beforeAll(async () => {
  [shop, other] = await Promise.all([newBusiness(), newBusiness()]);
  const promotion = (discountAmount: number, from: number, to: number) => ({
    businessId: shop.id,
    productId: shop.roses,
    title: "Попуст",
    discountAmount,
    startsAt: new Date(now.getTime() + from * DAY),
    endsAt: new Date(now.getTime() + to * DAY),
  });
  // Only the first one is active now.
  await db.promotion.createMany({
    data: [promotion(100, -1, 1), promotion(500, -5, -1), promotion(700, 1, 5)],
  });
});

afterAll(async () => {
  await db.business.deleteMany({ where: { id: { in: [shop.id, other.id] } } });
  await db.$disconnect();
});

const order = (igUsername: string, change: Partial<OrderPageInput> = {}, businessId = shop.id) =>
  createOrderFromPage(
    businessId,
    db,
    {
      items: [{ productId: shop.bear, variantId: null, quantity: 1 }],
      deliveryZoneId: shop.zone,
      customerName: "Ана",
      phone: "070 000 000",
      address: "ул. Тест 1",
      igUsername,
      ...change,
    },
    now,
  );
const problemsOf = async (items: OrderPageInput["items"]) => {
  const result = await order("problem", { items });
  return result.status === "wrong_items" ? Object.fromEntries(result.problems) : result.status;
};

describe("order page", () => {
  it("shows what can be bought now, without archived products and stock numbers", async () => {
    const page = await getOrderPage(shop.id, db, now);
    expect(page.products.map((p) => p.name)).toEqual(["Букет", "Мече"]);
    expect(page.products[0]!.options).toEqual([
      { variantId: shop.variant("црвени"), value: "црвени", price: 1000, inStock: true },
      { variantId: shop.variant("бели"), value: "бели", price: 1000, inStock: true },
      { variantId: shop.variant("голем"), value: "голем", price: 1600, inStock: true },
    ]);
    expect(page.products[1]).toEqual({
      id: shop.bear,
      name: "Мече",
      description: null,
      options: [{ variantId: null, value: null, price: 650, inStock: true }],
    });
    expect(page.zones.map((z) => z.city)).toEqual(["Куманово"]);
    expect(page.promotions.map((p) => p.discountAmount)).toEqual([100]);
  });
});

describe("order from the order page", () => {
  it("takes every price from the knowledge base", async () => {
    const result = await order("ceni", {
      items: [
        { productId: shop.roses, variantId: shop.variant("голем"), quantity: 1 },
        { productId: shop.roses, variantId: shop.variant("бели"), quantity: 2 },
        { productId: shop.bear, variantId: null, quantity: 1 },
      ],
    });
    const prices = { subtotal: 4250, discount: 300, deliveryPrice: 150, total: 4100 };
    expect(result).toEqual({ status: "created", orderId: expect.any(String), ...prices });

    const saved = await db.order.findFirstOrThrow({
      where: { igUsername: "ceni" },
      include: { items: { orderBy: { unitPrice: "desc" } } },
    });
    expect(saved).toMatchObject({
      ...prices,
      source: "order_page",
      status: "new",
      city: "Куманово",
      deliveryZoneId: shop.zone,
      customerName: "Ана",
    });
    expect(
      saved.items.map((i) => [i.productName, i.variantValue, i.quantity, i.unitPrice, i.lineTotal]),
    ).toEqual([
      ["Букет", "голем", 1, 1600, 1600],
      ["Букет", "бели", 2, 1000, 2000],
      ["Мече", null, 1, 650, 650],
    ]);
  });

  it("creates one lead for a new buyer, also for orders at the same time", async () => {
    await Promise.all([order("nov"), order("nov"), order("nov")]);
    const leads = await db.lead.findMany({
      where: { businessId: shop.id, username: "nov" },
      include: { orders: true },
    });
    expect(leads).toHaveLength(1);
    expect(leads[0]).toMatchObject({ status: "ordered", igScopedUserId: null });
    expect(leads[0]!.orders.map((o) => o.postId)).toEqual([null, null, null]);
  });

  it("uses the lead and the post of a buyer who commented", async () => {
    const data = { businessId: shop.id, username: "poznat" };
    await db.lead.create({ data });
    const lead = await db.lead.create({
      data: { ...data, igScopedUserId: "ig_poznat", firstPostId: shop.post },
    });
    // A buyer with the same username in another business is not the same lead.
    await db.lead.create({ data: { businessId: other.id, username: "poznat" } });
    await order("poznat");
    expect(await db.order.findFirst({ where: { igUsername: "poznat" } })).toMatchObject({
      leadId: lead.id,
      postId: shop.post,
    });
    expect((await db.lead.findUnique({ where: { id: lead.id } }))?.status).toBe("ordered");
  });

  it("refuses products it cannot sell", async () => {
    const roses = (value: string, quantity: number) => ({
      productId: shop.roses,
      variantId: shop.variant(value),
      quantity,
    });
    expect(
      await problemsOf([
        { productId: shop.bear, variantId: null, quantity: 1 },
        { productId: shop.archived, variantId: null, quantity: 1 },
        { productId: other.bear, variantId: null, quantity: 1 },
        { productId: shop.bear, variantId: shop.variant("бели"), quantity: 1 },
        { productId: shop.roses, variantId: null, quantity: 1 },
      ]),
    ).toEqual({
      1: { reason: "unavailable" },
      2: { reason: "unavailable" },
      3: { reason: "unavailable" },
      4: { reason: "variant_required" },
    });
    // Colors share the stock of the product, the size has its own.
    expect(await problemsOf([roses("црвени", 2), roses("бели", 3), roses("голем", 2)])).toEqual({
      1: { reason: "not_enough_stock", available: 4 },
      2: { reason: "not_enough_stock", available: 1 },
    });
    expect(await db.order.count({ where: { igUsername: "problem" } })).toBe(0);
    expect(await db.lead.count({ where: { username: "problem" } })).toBe(0);
  });

  it("refuses a delivery zone of another business", async () => {
    expect(await order("zona", { deliveryZoneId: other.zone })).toEqual({
      status: "unknown_zone",
    });
  });
});
