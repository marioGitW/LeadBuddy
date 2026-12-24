import { randomUUID } from "node:crypto";
import { createPrismaClient, getBusinessSettings } from "@leadbuddy/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// The real route handler against the local Postgres. Only the session cookie is faked.
const session = vi.hoisted(() => ({
  current: null as { user: { id: string; businessId: string; role: string } } | null,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: async () => session.current }));

const { PUT } = await import("./route");

const db = createPrismaClient();
const businessId = randomUUID();
const otherBusinessId = randomUUID();
const users = { owner: "", employee: "" };

beforeAll(async () => {
  for (const id of [businessId, otherBusinessId]) {
    await db.business.create({ data: { id, name: "Тест бизнис", slug: `test-${id}` } });
  }
  for (const role of ["owner", "employee"] as const) {
    const email = `test-${randomUUID()}@demo.local`;
    const user = await db.user.create({
      data: { businessId, email, name: "Тест", passwordHash: "x", role },
    });
    users[role] = user.id;
  }
});

afterAll(async () => {
  await db.business.deleteMany({ where: { id: { in: [businessId, otherBusinessId] } } });
  await db.$disconnect();
});

function logIn(id: string) {
  session.current = { user: { id, businessId, role: "owner" } };
}

const settings = {
  name: "Цвеќарница",
  tone: "informal",
  automationLevel: 2,
  privateRepliesEnabled: true,
  testAccounts: ["ana_test"],
};
const save = (body: unknown) =>
  PUT(
    new Request("http://localhost/api/settings", { method: "PUT", body: JSON.stringify(body) }),
    undefined,
  );
const errorFields = async (response: Response) =>
  Object.keys(((await response.json()) as { fields?: object }).fields ?? {});

beforeEach(() => logIn(users.owner));

describe("settings API", () => {
  it("starts a new business at level 1 with private messages off (AC-S6)", async () => {
    expect(await getBusinessSettings(otherBusinessId, db)).toMatchObject({
      automationLevel: 1,
      privateRepliesEnabled: false,
      testAccounts: [],
    });
  });

  it("saves the settings of the owner's business only", async () => {
    const other = await getBusinessSettings(otherBusinessId, db);
    // A business ID or slug in the body is ignored.
    const response = await save({ ...settings, id: otherBusinessId, slug: "hacked" });
    expect(response.status).toBe(204);
    expect(await getBusinessSettings(businessId, db)).toEqual(settings);
    expect(await getBusinessSettings(otherBusinessId, db)).toEqual(other);
    expect(await db.business.count({ where: { slug: "hacked" } })).toBe(0);
  });

  it("cleans test accounts to the form the worker compares", async () => {
    await save({ ...settings, testAccounts: [" @Ana_Test", "ana_test", "", "Marko.99"] });
    expect((await getBusinessSettings(businessId, db)).testAccounts).toEqual([
      "ana_test",
      "marko.99",
    ]);
  });

  it("refuses wrong values and saves nothing", async () => {
    const before = await getBusinessSettings(businessId, db);
    const cases: [object, string][] = [
      [{ name: "  " }, "name"],
      [{ tone: "rude" }, "tone"],
      [{ automationLevel: 0 }, "automationLevel"],
      [{ automationLevel: 4 }, "automationLevel"],
      [{ automationLevel: "3" }, "automationLevel"],
      [{ privateRepliesEnabled: "yes" }, "privateRepliesEnabled"],
      [{ testAccounts: ["ana test"] }, "testAccounts"],
      [{ testAccounts: ["ана"] }, "testAccounts"],
    ];
    for (const [change, field] of cases) {
      const response = await save({ ...settings, ...change });
      expect([response.status, await errorFields(response)]).toEqual([400, [field]]);
    }
    expect(await getBusinessSettings(businessId, db)).toEqual(before);
  });

  it("answers 403 to an employee and 401 without a session (AC-S7)", async () => {
    const before = await getBusinessSettings(businessId, db);
    logIn(users.employee);
    expect((await save({ ...settings, automationLevel: 3 })).status).toBe(403);
    session.current = null;
    expect((await save({ ...settings, automationLevel: 3 })).status).toBe(401);
    expect(await getBusinessSettings(businessId, db)).toEqual(before);
  });
});
