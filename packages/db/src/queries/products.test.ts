import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "../client.ts";
import { matchProducts } from "./knowledge.ts";
import {
  createProduct,
  getProduct,
  listProducts,
  type ProductInput,
  setProductArchived,
  updateProduct,
} from "./products.ts";
import { findSessionUser } from "./users.ts";

// Each run creates its own two businesses and deletes them at the end (cascade).
const db = createPrismaClient();
const businessId = randomUUID();
const otherBusinessId = randomUUID();

beforeAll(async () => {
  for (const id of [businessId, otherBusinessId]) {
    await db.business.create({ data: { id, name: "Тест бизнис", slug: `test-${id}` } });
  }
});

afterAll(async () => {
  await db.business.deleteMany({ where: { id: { in: [businessId, otherBusinessId] } } });
  await db.$disconnect();
});

const red = { attribute: "color", value: "црвени", aliases: ["crveni"], priceDelta: 0 } as const;
const white = { attribute: "color", value: "бели", aliases: ["beli"], priceDelta: 50 } as const;

function input(overrides: Partial<ProductInput> = {}): ProductInput {
  return {
    name: "Букет божури",
    description: null,
    price: 900,
    stock: 4,
    aliases: ["божури", "bozuri"],
    variants: [
      { ...red, aliases: [...red.aliases], stock: null },
      { ...white, aliases: [...white.aliases], stock: 2 },
    ],
    ...overrides,
  };
}

async function created(overrides: Partial<ProductInput> = {}) {
  const { id } = await createProduct(businessId, db, input(overrides));
  return (await getProduct(businessId, db, id))!;
}

describe("products", () => {
  it("creates a product with variants that comments match in both scripts", async () => {
    const product = await created();
    expect(product.variants.map((v) => [v.value, v.priceDelta, v.stock])).toEqual([
      ["црвени", 0, null],
      ["бели", 50, 2],
    ]);
    for (const text of ["колку чинат божурите?", "kolku cinat bozurite?"]) {
      const matches = await matchProducts(businessId, db, text);
      expect(matches.map((m) => m.id)).toContain(product.id);
    }
  });

  it("returns variants in the order they were added", async () => {
    const values = Array.from({ length: 25 }, (_, i) => `големина ${i + 1}`);
    const product = await created({
      variants: values.map((value) => ({
        attribute: "size",
        value,
        aliases: [],
        priceDelta: 0,
        stock: null,
      })),
    });
    expect(product.variants.map((v) => v.value)).toEqual(values);
  });

  it("updates the normalized aliases when name and aliases change", async () => {
    const product = await created({ name: "Сончогледи", aliases: ["soncogledi"] });
    await updateProduct(
      businessId,
      db,
      product.id,
      input({ name: "Каранфили", aliases: ["karanfili"], variants: [] }),
    );
    const ids = async (text: string) =>
      (await matchProducts(businessId, db, text)).map((m) => m.id);
    expect(await ids("ima li karanfili")).toContain(product.id);
    expect(await ids("ima li soncogledi")).not.toContain(product.id);
  });

  it("keeps variant IDs on edit, adds new variants and deletes removed ones", async () => {
    const product = await created();
    const [first] = product.variants;
    await updateProduct(
      businessId,
      db,
      product.id,
      input({
        variants: [
          { ...first!, value: "темно црвени" },
          { attribute: "size", value: "голем", aliases: [], priceDelta: 300, stock: null },
        ],
      }),
    );
    const after = (await getProduct(businessId, db, product.id))!;
    expect(after.variants.map((v) => v.value)).toEqual(["темно црвени", "голем"]);
    expect(after.variants[0]!.id).toBe(first!.id);
  });

  it("lets two variants swap values", async () => {
    const product = await created();
    const [a, b] = product.variants;
    await updateProduct(
      businessId,
      db,
      product.id,
      input({
        variants: [
          { ...a!, value: b!.value },
          { ...b!, value: a!.value },
        ],
      }),
    );
    const after = (await getProduct(businessId, db, product.id))!;
    expect(after.variants.map((v) => [v.id, v.value])).toEqual([
      [a!.id, "бели"],
      [b!.id, "црвени"],
    ]);
  });

  it("hides archived products from the list and from matching, and restores them", async () => {
    const product = await created({ name: "Фрезии", aliases: ["frezii"], variants: [] });
    const isListed = async (archived: boolean) =>
      (await listProducts(businessId, db, { archived })).some((p) => p.id === product.id);
    const isMatched = async () =>
      (await matchProducts(businessId, db, "frezii")).some((m) => m.id === product.id);

    expect(await setProductArchived(businessId, db, product.id, true)).toBe(true);
    expect([await isListed(false), await isListed(true), await isMatched()]).toEqual([
      false,
      true,
      false,
    ]);

    await setProductArchived(businessId, db, product.id, false);
    expect([await isListed(false), await isListed(true), await isMatched()]).toEqual([
      true,
      false,
      true,
    ]);
  });

  it("never reads or changes a product of another business", async () => {
    const product = await created({ name: "Ирис" });
    expect(await getProduct(otherBusinessId, db, product.id)).toBeNull();
    expect(await updateProduct(otherBusinessId, db, product.id, input({ name: "Туѓ" }))).toBe(
      false,
    );
    expect(await setProductArchived(otherBusinessId, db, product.id, true)).toBe(false);
    expect(await listProducts(otherBusinessId, db)).toEqual([]);

    const after = (await getProduct(businessId, db, product.id))!;
    expect(after).toEqual(product);
  });

  it("does not take over a variant of another product by its ID", async () => {
    const source = await created({ name: "Прв" });
    const target = await created({ name: "Втор", variants: [] });
    await updateProduct(
      businessId,
      db,
      target.id,
      input({ name: "Втор", variants: [{ ...source.variants[0]!, value: "сини" }] }),
    );
    expect((await getProduct(businessId, db, source.id))!.variants).toEqual(source.variants);
    const after = (await getProduct(businessId, db, target.id))!;
    expect(after.variants.map((v) => v.value)).toEqual(["сини"]);
    expect(after.variants[0]!.id).not.toBe(source.variants[0]!.id);
  });
});

describe("findSessionUser", () => {
  it("returns the current role, and nothing for a removed user or another business", async () => {
    const user = await db.user.create({
      data: {
        businessId,
        email: `test-${randomUUID()}@demo.local`,
        name: "Тест",
        passwordHash: "x",
        role: "owner",
      },
    });
    expect((await findSessionUser(businessId, db, user.id))?.role).toBe("owner");
    expect(await findSessionUser(otherBusinessId, db, user.id)).toBeNull();

    await db.user.update({ where: { id: user.id }, data: { role: "employee" } });
    expect((await findSessionUser(businessId, db, user.id))?.role).toBe("employee");

    await db.user.delete({ where: { id: user.id } });
    expect(await findSessionUser(businessId, db, user.id)).toBeNull();
  });
});
