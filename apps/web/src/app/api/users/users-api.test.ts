import { randomUUID } from "node:crypto";
import { createPrismaClient, findUserForLogin, listUsers } from "@leadbuddy/db";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { verifyCredentials } from "@/lib/credentials";

// The real route handlers against the local Postgres. Only the session cookie is faked.
const session = vi.hoisted(() => ({
  current: null as { user: { id: string; businessId: string; role: string } } | null,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: async () => session.current }));

const { POST } = await import("./route");
const { DELETE, PUT } = await import("./[id]/route");
const { PUT: changePassword } = await import("../account/password/route");

const db = createPrismaClient();
const businessIds: string[] = [];
let businessId = "";
let ownerId = "";

const newEmail = () => `test-${randomUUID()}@demo.local`;
const request = (body?: unknown) =>
  new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body ?? null) });
const context = (id: string) => ({ params: Promise.resolve({ id }) });
const errorFields = async (response: Response) =>
  Object.keys(((await response.json()) as { fields?: object }).fields ?? {});
const canLogIn = async (email: string, password: string) =>
  (await verifyCredentials({ email, password }, (e) => findUserForLogin(db, e))) !== null;

function logIn(id: string, business = businessId) {
  session.current = { user: { id, businessId: business, role: "owner" } };
}

async function newBusiness() {
  const id = randomUUID();
  businessIds.push(id);
  await db.business.create({ data: { id, name: "Тест бизнис", slug: `test-${id}` } });
  const owner = await db.user.create({
    data: { businessId: id, email: newEmail(), name: "Газда", role: "owner", passwordHash: "x" },
  });
  return { id, ownerId: owner.id };
}

beforeEach(async () => {
  ({ id: businessId, ownerId } = await newBusiness());
  logIn(ownerId);
});

afterAll(async () => {
  await db.business.deleteMany({ where: { id: { in: businessIds } } });
  await db.$disconnect();
});

const PASSWORD = "прва-лозинка";

async function add(role = "employee") {
  const user = { name: "Ана", email: newEmail(), role };
  expect((await POST(request({ ...user, password: PASSWORD }), undefined)).status).toBe(201);
  const { id } = (await listUsers(businessId, db)).find((u) => u.email === user.email)!;
  return { ...user, id };
}

describe("users API", () => {
  it("adds a user who can log in with the password from the owner", async () => {
    const user = await add();
    expect(await canLogIn(user.email, PASSWORD)).toBe(true);
    expect(await canLogIn(user.email, "друга-лозинка")).toBe(false);
  });

  it("changes a user, and the password only when one is given", async () => {
    const user = await add();
    const email = newEmail();
    const change = { name: "Ана Марија", email: ` ${email.toUpperCase()} `, role: "owner" };
    expect((await PUT(request({ ...change, password: "" }), context(user.id))).status).toBe(204);
    expect(await listUsers(businessId, db)).toContainEqual({ ...change, email, id: user.id });
    expect(await canLogIn(email, PASSWORD)).toBe(true);

    await PUT(request({ ...change, password: "нова-лозинка" }), context(user.id));
    expect(await canLogIn(email, PASSWORD)).toBe(false);
    expect(await canLogIn(email, "нова-лозинка")).toBe(true);
  });

  it("deletes a user, who loses access at once", async () => {
    const user = await add("owner");
    expect((await DELETE(request(), context(user.id))).status).toBe(204);
    logIn(user.id);
    expect((await DELETE(request(), context(ownerId))).status).toBe(401);
  });

  it("protects the owner's own role, account and password", async () => {
    const [self] = await listUsers(businessId, db);
    const put = (change: object) =>
      PUT(request({ ...self, password: "", ...change }), context(ownerId));
    expect((await put({ role: "employee" })).status).toBe(409);
    expect((await put({ password: "нова-лозинка" })).status).toBe(400);
    expect((await DELETE(request(), context(ownerId))).status).toBe(409);
    expect((await put({ name: "Ново име" })).status).toBe(204);
    expect(await listUsers(businessId, db)).toEqual([{ ...self, name: "Ново име" }]);
  });

  it("refuses wrong input and a used email", async () => {
    const user = { name: "Ана", email: newEmail(), role: "employee", password: PASSWORD };
    const cases: [object, string[]][] = [
      [{ name: "" }, ["name"]],
      [{ email: "ana" }, ["email"]],
      [{ role: "admin" }, ["role"]],
      [{ password: "1234567" }, ["password"]],
      [{ password: "ш".repeat(37) }, ["password"]],
    ];
    for (const [change, fields] of cases) {
      const response = await POST(request({ ...user, ...change }), undefined);
      expect([response.status, await errorFields(response)]).toEqual([400, fields]);
    }
    const other = await newBusiness();
    const [taken] = await listUsers(other.id, db);
    const response = await POST(request({ ...user, email: taken!.email }), undefined);
    expect([response.status, await errorFields(response)]).toEqual([409, ["email"]]);
    expect(await listUsers(businessId, db)).toHaveLength(1);
  });

  it("answers 403 to an employee, and 404 for a user of another business", async () => {
    const user = await add();
    const before = await listUsers(businessId, db);
    const attack = { name: "Х", email: newEmail(), role: "owner", password: PASSWORD };

    logIn(user.id);
    expect((await POST(request(attack), undefined)).status).toBe(403);
    expect((await PUT(request(attack), context(user.id))).status).toBe(403);
    expect((await DELETE(request(), context(ownerId))).status).toBe(403);

    const other = await newBusiness();
    logIn(other.ownerId, other.id);
    for (const id of [user.id, "not-an-id"]) {
      expect((await PUT(request(attack), context(id))).status).toBe(404);
      expect((await DELETE(request(), context(id))).status).toBe(404);
    }
    expect(await listUsers(businessId, db)).toEqual(before);
    expect(await canLogIn(user.email, PASSWORD)).toBe(true);
  });
});

describe("own password API", () => {
  const form = (change: object = {}) =>
    request({
      currentPassword: PASSWORD,
      newPassword: "моја-лозинка",
      repeatPassword: "моја-лозинка",
      ...change,
    });

  it("lets an employee replace their own password", async () => {
    const user = await add();
    const colleague = await add();
    logIn(user.id);
    expect((await changePassword(form(), undefined)).status).toBe(204);
    expect(await canLogIn(user.email, PASSWORD)).toBe(false);
    expect(await canLogIn(user.email, "моја-лозинка")).toBe(true);
    expect(await canLogIn(colleague.email, PASSWORD)).toBe(true);
  });

  it("needs the current password and the new one twice", async () => {
    const user = await add();
    logIn(user.id);
    const cases: [object, string[]][] = [
      [{ currentPassword: "погрешна" }, ["currentPassword"]],
      [{ currentPassword: "" }, ["currentPassword"]],
      [{ repeatPassword: "друга-лозинка" }, ["repeatPassword"]],
      [{ newPassword: "кратка", repeatPassword: "" }, ["newPassword", "repeatPassword"]],
    ];
    for (const [change, fields] of cases) {
      const response = await changePassword(form(change), undefined);
      expect([response.status, await errorFields(response)]).toEqual([400, fields]);
    }
    expect((await changePassword(request(), undefined)).status).toBe(400);
    session.current = null;
    expect((await changePassword(form(), undefined)).status).toBe(401);
    expect(await canLogIn(user.email, PASSWORD)).toBe(true);
  });
});
