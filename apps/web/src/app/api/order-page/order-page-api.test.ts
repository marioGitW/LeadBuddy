import { randomUUID } from "node:crypto";
import { createPrismaClient } from "@leadbuddy/db";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// The real route handler against the local Postgres. There is no session, buyers do not log in.
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: async () => null }));

const { POST } = await import("./[slug]/route");

const db = createPrismaClient();
const businessId = randomUUID();
const slug = `test-${businessId}`;
let productId = "";
let deliveryZoneId = "";

beforeAll(async () => {
  const business = await db.business.create({
    data: {
      id: businessId,
      name: "Тест бизнис",
      slug,
      products: { create: { name: "Мече", price: 650, stock: 2 } },
      deliveryZones: {
        create: { city: "Скопје", cityNormalized: "skopje", price: 100, deliveryTime: "утре" },
      },
    },
    include: { products: true, deliveryZones: true },
  });
  productId = business.products[0]!.id;
  deliveryZoneId = business.deliveryZones[0]!.id;
});

afterAll(async () => {
  await db.business.deleteMany({ where: { id: businessId } });
  await db.$disconnect();
});

const input = (igUsername = "kupuvac") => ({
  items: [{ productId, variantId: null, quantity: 1 }] as object[],
  deliveryZoneId,
  customerName: "Ана",
  phone: "+389 70 000-000",
  address: "ул. Тест 1",
  igUsername,
});
const send = (body: unknown, { to = slug, ip = randomUUID() as string } = {}) =>
  POST(
    new Request("http://localhost/api/order-page", {
      method: "POST",
      headers: { "cf-connecting-ip": ip },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ slug: to }) },
  );
const errorFields = async (response: Response) =>
  Object.keys(((await response.json()) as { fields?: object }).fields ?? {});

describe("order page API", () => {
  it("saves an order without login and ignores prices from the buyer", async () => {
    const [item] = input().items;
    const response = await send({
      ...input(" @Ana.Shop "),
      items: [{ ...item, unitPrice: 1 }],
      total: 1,
      status: "paid",
      businessId: randomUUID(),
    });
    expect(response.status).toBe(201);
    const receipt = { subtotal: 650, discount: 0, deliveryPrice: 100, total: 750 };
    expect(await response.json()).toEqual(receipt);
    expect(await db.order.findFirst({ where: { igUsername: "ana.shop" } })).toMatchObject({
      ...receipt,
      businessId,
      status: "new",
    });
  });

  it("refuses wrong input", async () => {
    const [item] = input().items;
    const cases: [object, string][] = [
      [{ items: [] }, "items"],
      [{ items: [{ ...item, quantity: 0 }] }, "items.0.quantity"],
      [{ items: [{ ...item, quantity: 1.5 }] }, "items.0.quantity"],
      [{ items: [{ ...item, quantity: 100 }] }, "items.0.quantity"],
      [{ items: [{ ...item, productId: "x" }] }, "items.0.productId"],
      [{ deliveryZoneId: "" }, "deliveryZoneId"],
      [{ customerName: " " }, "customerName"],
      [{ phone: "070" }, "phone"],
      [{ phone: "нема телефон 070000000" }, "phone"],
      [{ address: "" }, "address"],
      [{ igUsername: "@" }, "igUsername"],
      [{ igUsername: "ана" }, "igUsername"],
    ];
    for (const [change, field] of cases) {
      const response = await send({ ...input(), ...change });
      expect([change, response.status, await errorFields(response)]).toEqual([
        change,
        400,
        [field],
      ]);
    }
    expect((await send(null)).status).toBe(400);
  });

  it("answers 409 for products and cities that are not there any more", async () => {
    const [item] = input().items;
    for (const [change, field] of [
      [{ items: [item, { ...item, quantity: 2 }] }, "items.1.quantity"],
      [{ items: [{ ...item, productId: randomUUID() }] }, "items.0.productId"],
      [{ deliveryZoneId: randomUUID() }, "deliveryZoneId"],
    ] as const) {
      const response = await send({ ...input(), ...change });
      expect([response.status, await errorFields(response)]).toEqual([409, [field]]);
    }
  });

  it("answers 404 for an unknown address", async () => {
    expect((await send(input(), { to: "nema-takva" })).status).toBe(404);
  });

  it("stops one visitor after 10 orders, but not others", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      statuses.push((await send(input("mnogu"), { ip: "same" })).status);
    }
    expect(statuses).toEqual([...Array<number>(10).fill(201), 429]);
    expect((await send(input("drug"), { ip: "other" })).status).toBe(201);
  });
});
