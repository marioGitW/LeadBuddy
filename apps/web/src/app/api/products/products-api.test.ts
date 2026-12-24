import { randomUUID } from "node:crypto";
import { createPrismaClient, getProduct, listProducts } from "@leadbuddy/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// The real route handlers against the local Postgres. Only the session cookie is faked.
const session = vi.hoisted(() => ({
  current: null as { user: { id: string; businessId: string; role: string } } | null,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: async () => session.current }));

const { POST } = await import("./route");
const { PATCH, PUT } = await import("./[id]/route");

const db = createPrismaClient();
const businessId = randomUUID();
const otherBusinessId = randomUUID();
const users = { owner: "", employee: "", otherOwner: "" };

async function createUser(business: string, role: "owner" | "employee") {
  const email = `test-${randomUUID()}@demo.local`;
  const user = await db.user.create({
    data: { businessId: business, email, name: "Тест", passwordHash: "x", role },
  });
  return user.id;
}

beforeAll(async () => {
  for (const id of [businessId, otherBusinessId]) {
    await db.business.create({ data: { id, name: "Тест бизнис", slug: `test-${id}` } });
  }
  users.owner = await createUser(businessId, "owner");
  users.employee = await createUser(businessId, "employee");
  users.otherOwner = await createUser(otherBusinessId, "owner");
});

afterAll(async () => {
  await db.business.deleteMany({ where: { id: { in: [businessId, otherBusinessId] } } });
  await db.$disconnect();
});

function logIn(id: string, business = businessId, role = "owner") {
  session.current = { user: { id, businessId: business, role } };
}

beforeEach(() => logIn(users.owner));

const product = {
  name: "Букет божури",
  description: null,
  price: 900,
  stock: 4,
  aliases: ["божури", "bozuri"],
  variants: [{ attribute: "color", value: "бели", aliases: [], priceDelta: 0, stock: null }],
};

const request = (body: unknown) =>
  new Request("http://localhost/api/products", { method: "POST", body: JSON.stringify(body) });
const context = (id: string) => ({ params: Promise.resolve({ id }) });

async function addProduct(): Promise<string> {
  const response = await POST(request(product), undefined);
  expect(response.status).toBe(201);
  return ((await response.json()) as { id: string }).id;
}

describe("products API", () => {
  it("lets the owner add, change, archive and restore a product", async () => {
    const id = await addProduct();
    expect((await PUT(request({ ...product, price: 950 }), context(id))).status).toBe(200);
    expect((await getProduct(businessId, db, id))?.price).toBe(950);

    expect((await PATCH(request({ archived: true }), context(id))).status).toBe(200);
    expect((await getProduct(businessId, db, id))?.archivedAt).not.toBeNull();
    expect((await PATCH(request({ archived: false }), context(id))).status).toBe(200);
    expect((await getProduct(businessId, db, id))?.archivedAt).toBeNull();
  });

  it("answers 403 to an employee and changes nothing", async () => {
    const id = await addProduct();
    const before = await listProducts(businessId, db);

    logIn(users.employee, businessId, "employee");
    expect((await POST(request(product), undefined)).status).toBe(403);
    expect((await PUT(request({ ...product, price: 1 }), context(id))).status).toBe(403);
    expect((await PATCH(request({ archived: true }), context(id))).status).toBe(403);
    expect(await listProducts(businessId, db)).toEqual(before);
  });

  it("uses the role in the database, not the older one in the session", async () => {
    logIn(users.employee, businessId, "owner");
    expect((await POST(request(product), undefined)).status).toBe(403);
  });

  it("answers 401 without a session and to a removed user", async () => {
    session.current = null;
    expect((await POST(request(product), undefined)).status).toBe(401);

    const removed = await createUser(businessId, "owner");
    await db.user.delete({ where: { id: removed } });
    logIn(removed);
    expect((await POST(request(product), undefined)).status).toBe(401);
  });

  it("answers 404 for a product of another business and for a broken ID", async () => {
    const id = await addProduct();
    logIn(users.otherOwner, otherBusinessId);
    expect((await PUT(request({ ...product, price: 1 }), context(id))).status).toBe(404);
    expect((await PATCH(request({ archived: true }), context(id))).status).toBe(404);
    expect((await PUT(request(product), context("not-an-id"))).status).toBe(404);
    expect(await getProduct(businessId, db, id)).toMatchObject({ price: 900, archivedAt: null });
  });

  it("answers 400 with the wrong fields", async () => {
    const response = await POST(
      request({ ...product, name: " ", variants: [{ ...product.variants[0], value: "" }] }),
      undefined,
    );
    expect(response.status).toBe(400);
    const { fields } = (await response.json()) as { fields: Record<string, string> };
    expect(Object.keys(fields)).toEqual(["name", "variants.0.value"]);

    const broken = new Request("http://localhost/api/products", { method: "POST", body: "{" });
    expect((await POST(broken, undefined)).status).toBe(400);
  });
});
