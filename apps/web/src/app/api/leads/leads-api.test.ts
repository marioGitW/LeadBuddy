import { randomUUID } from "node:crypto";
import { createPrismaClient } from "@leadbuddy/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// The real route handlers against the local Postgres. Only the session cookie is faked.
const session = vi.hoisted(() => ({
  current: null as { user: { id: string; businessId: string; role: string } } | null,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: async () => session.current }));

const { PATCH } = await import("./[id]/route");
const { POST } = await import("./[id]/merge/route");

const db = createPrismaClient();
const businessId = randomUUID();
const otherId = randomUUID();
const userIds = new Map<string, string>();

beforeAll(async () => {
  for (const id of [businessId, otherId]) {
    const { users } = await db.business.create({
      data: {
        id,
        name: "Тест бизнис",
        slug: `test-${id}`,
        users: {
          create: {
            email: `test-${id}@demo.local`,
            name: "Ана",
            role: "employee",
            passwordHash: "x",
          },
        },
      },
      include: { users: true },
    });
    userIds.set(id, users[0]!.id);
  }
});

const logInTo = (id: string) => {
  session.current = { user: { id: userIds.get(id)!, businessId: id, role: "employee" } };
};
beforeEach(() => logInTo(businessId));

afterAll(async () => {
  await db.business.deleteMany({ where: { id: { in: [businessId, otherId] } } });
  await db.$disconnect();
});

const newLead = (username: string, fromInstagram = false) =>
  db.lead.create({
    data: { businessId, username, igScopedUserId: fromInstagram ? `ig_${username}` : null },
  });
const context = (id: string) => ({ params: Promise.resolve({ id }) });
const request = (body: unknown) =>
  new Request("http://localhost/api/leads", { method: "POST", body: JSON.stringify(body) });
const setStatus = (id: string, body: unknown) => PATCH(request(body), context(id));
const merge = (id: string, body: unknown) => POST(request(body), context(id));

describe("leads API", () => {
  it("lets an employee change the status, but never to ordered", async () => {
    const lead = await newLead("status");
    expect((await setStatus(lead.id, { status: "contacted" })).status).toBe(204);
    for (const body of [null, {}, { status: "ordered" }, { status: "x" }]) {
      expect([body, (await setStatus(lead.id, body)).status]).toEqual([body, 400]);
    }
    expect((await db.lead.findUnique({ where: { id: lead.id } }))?.status).toBe("contacted");
  });

  it("answers 409 when the lead has an order", async () => {
    const lead = await newLead("naracal");
    await db.order.create({
      data: {
        businessId,
        leadId: lead.id,
        source: "order_page",
        city: "Скопје",
        subtotal: 100,
        deliveryPrice: 0,
        total: 100,
      },
    });
    expect((await setStatus(lead.id, { status: "lost" })).status).toBe(409);
  });

  it("merges by username, typed with or without @", async () => {
    const lead = await newLead("ana.shop", true);
    const typo = await newLead("ana.shp");
    expect((await merge(lead.id, { username: " @Ana.Shp " })).status).toBe(204);
    expect(await db.lead.count({ where: { id: { in: [lead.id, typo.id] } } })).toBe(1);
  });

  it("says what is wrong with the username", async () => {
    const lead = await newLead("eden", true);
    await newLead("dva", true);
    for (const [username, status] of [
      ["", 400],
      ["ана", 400],
      ["nema_takov", 404],
      ["dva", 409],
    ] as const) {
      const response = await merge(lead.id, { username });
      const { fields } = (await response.json()) as { fields?: object };
      expect([username, response.status, Object.keys(fields ?? {})]).toEqual([
        username,
        status,
        ["username"],
      ]);
    }
  });

  it("answers 401 without login and 404 for a lead of another business", async () => {
    const lead = await newLead("tugj");
    logInTo(otherId);
    for (const id of [lead.id, "not-an-id"]) {
      expect((await setStatus(id, { status: "lost" })).status).toBe(404);
      expect((await merge(id, { username: "dva" })).status).toBe(404);
    }
    session.current = null;
    expect((await setStatus(lead.id, { status: "lost" })).status).toBe(401);
    expect((await merge(lead.id, { username: "dva" })).status).toBe(401);
  });
});
