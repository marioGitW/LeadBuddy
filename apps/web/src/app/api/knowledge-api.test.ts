import { randomUUID } from "node:crypto";
import {
  createPrismaClient,
  listDeliveryZones,
  listKbRules,
  listPromotions,
  type PromotionOverlap,
} from "@leadbuddy/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Delivery zones, promotions and rules: the real route handlers against the local Postgres.
// Only the session cookie is faked.
const session = vi.hoisted(() => ({
  current: null as { user: { id: string; businessId: string; role: string } } | null,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: async () => session.current }));

const zones = {
  ...(await import("./delivery-zones/route")),
  item: await import("./delivery-zones/[id]/route"),
};
const promotions = {
  ...(await import("./promotions/route")),
  item: await import("./promotions/[id]/route"),
};
const rules = {
  ...(await import("./kb-rules/route")),
  item: await import("./kb-rules/[id]/route"),
};

const db = createPrismaClient();
const businessId = randomUUID();
const otherBusinessId = randomUUID();
const users = { owner: "", employee: "", otherOwner: "" };

const zone = { city: "Штип", price: 180, deliveryTime: "следниот ден" };
const promotion = {
  title: "Попуст",
  productId: null,
  discountType: "percent",
  discountValue: 10,
  startsOn: "2026-12-01",
  endsOn: "2026-12-31",
};
const rule = { type: "faq", topic: "Работно време?", answer: "Од 9 до 20 часот." };

const list = {
  zones: () => listDeliveryZones(businessId, db),
  promotions: () => listPromotions(businessId, db, new Date()),
  rules: () => listKbRules(businessId, db),
};
const resources = [
  { name: "delivery-zones", api: zones, body: zone, list: list.zones },
  { name: "promotions", api: promotions, body: promotion, list: list.promotions },
  { name: "kb-rules", api: rules, body: rule, list: list.rules },
];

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

function logIn(id: string, business = businessId) {
  session.current = { user: { id, businessId: business, role: "owner" } };
}

beforeEach(async () => {
  logIn(users.owner);
  for (const table of [db.deliveryZone, db.promotion, db.kbRule]) {
    await (table as typeof db.kbRule).deleteMany({ where: { businessId } });
  }
});

const request = (body?: unknown) =>
  new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body ?? null) });
const context = (id: string) => ({ params: Promise.resolve({ id }) });
const errorFields = async (response: Response) =>
  Object.keys(((await response.json()) as { fields?: object }).fields ?? {});

describe.each(resources)("$name API", ({ api, body, list }) => {
  async function add() {
    expect((await api.POST(request(body), undefined)).status).toBe(201);
    return (await list())[0]!.id;
  }

  it("lets the owner add, change and delete", async () => {
    const id = await add();
    expect((await api.item.PUT(request(body), context(id))).status).toBe(204);
    expect(await list()).toHaveLength(1);
    expect((await api.item.DELETE(request(), context(id))).status).toBe(204);
    expect(await list()).toEqual([]);
    expect((await api.item.DELETE(request(), context(id))).status).toBe(404);
  });

  it("answers 403 to an employee and 401 without a session", async () => {
    const id = await add();
    const before = await list();
    for (const status of [403, 401]) {
      if (status === 403) logIn(users.employee);
      else session.current = null;
      expect((await api.POST(request(body), undefined)).status).toBe(status);
      expect((await api.item.PUT(request(body), context(id))).status).toBe(status);
      expect((await api.item.DELETE(request(), context(id))).status).toBe(status);
    }
    expect(await list()).toEqual(before);
  });

  it("answers 404 for another business and for a broken ID", async () => {
    const id = await add();
    const before = await list();
    logIn(users.otherOwner, otherBusinessId);
    for (const wrong of [id, "not-an-id"]) {
      expect((await api.item.PUT(request(body), context(wrong))).status).toBe(404);
      expect((await api.item.DELETE(request(), context(wrong))).status).toBe(404);
    }
    expect(await list()).toEqual(before);
  });

  it("answers 400 for an empty body", async () => {
    expect((await api.POST(request({}), undefined)).status).toBe(400);
    expect((await api.POST(request(), undefined)).status).toBe(400);
  });
});

describe("validation", () => {
  it("wants the city in Cyrillic and only once", async () => {
    const latin = await zones.POST(request({ ...zone, city: "Stip" }), undefined);
    expect([latin.status, await errorFields(latin)]).toEqual([400, ["city"]]);

    await zones.POST(request(zone), undefined);
    const again = await zones.POST(request({ ...zone, city: "штип" }), undefined);
    expect([again.status, await errorFields(again)]).toEqual([409, ["city"]]);
  });

  it("checks the discount, the days and the product of a promotion", async () => {
    const cases: [object, string[]][] = [
      [{ discountValue: 101 }, ["discountValue"]],
      [{ discountValue: 0 }, ["discountValue"]],
      [{ endsOn: "2026-11-30" }, ["endsOn"]],
      [{ startsOn: "", endsOn: "2026-02-30" }, ["startsOn", "endsOn"]],
      [{ productId: randomUUID() }, ["productId"]],
    ];
    for (const [change, fields] of cases) {
      const response = await promotions.POST(request({ ...promotion, ...change }), undefined);
      expect([response.status, await errorFields(response)]).toEqual([400, fields]);
    }
    expect(await list.promotions()).toEqual([]);
  });

  it("stores a topic for a human without an answer", async () => {
    await rules.POST(request({ type: "never_auto", topic: "рекламации", answer: "x" }), undefined);
    expect(await list.rules()).toMatchObject([
      { type: "never_auto", topic: "рекламации", answer: null },
    ]);
  });
});

describe("overlapping promotions", () => {
  it("answers 409 with the overlap, and switches when the owner confirms", async () => {
    await promotions.POST(request(promotion), undefined);
    const next = { ...promotion, title: "Нова", startsOn: "2026-12-20", discountType: "amount" };
    const refused = await promotions.POST(request(next), undefined);
    expect(refused.status).toBe(409);
    const { overlaps } = (await refused.json()) as { overlaps: PromotionOverlap[] };
    expect(overlaps).toMatchObject([{ title: "Попуст", newEndsOn: "2026-12-19" }]);

    const replaceIds = overlaps.map((overlap) => overlap.id);
    const confirmed = await promotions.POST(request({ ...next, replaceIds }), undefined);
    expect(confirmed.status).toBe(201);
    expect(await list.promotions()).toMatchObject([
      { title: "Нова", discountPercent: null, discountAmount: 10 },
      { title: "Попуст", endsOn: "2026-12-19" },
    ]);
  });
});
