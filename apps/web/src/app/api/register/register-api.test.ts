import { randomUUID } from "node:crypto";
import { createPrismaClient, findUserForLogin } from "@leadbuddy/db";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { verifyCredentials } from "@/lib/credentials";

// The real route handler against the local Postgres. Only the session cookie is faked.
const signIn = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: async () => null, signIn }));

const { POST } = await import("./route");

const db = createPrismaClient();
const run = randomUUID().slice(0, 8);
let next = 0;

beforeEach(() => signIn.mockClear());

afterAll(async () => {
  await db.business.deleteMany({ where: { slug: { startsWith: `test-${run}` } } });
  await db.$disconnect();
});

const input = () => ({
  businessName: "Цвеќарница Роза",
  slug: `test-${run}-${++next}`,
  ownerName: "Ана",
  email: `test-${run}-${next}@demo.local`,
  password: "моја-лозинка",
  repeatPassword: "моја-лозинка",
});

const register = (body: unknown, ip: string = randomUUID()) =>
  POST(
    new Request("http://localhost/api/register", {
      method: "POST",
      headers: { "cf-connecting-ip": ip },
      body: JSON.stringify(body),
    }),
  );
const errorFields = async (response: Response) =>
  Object.keys(((await response.json()) as { fields?: object }).fields ?? {});

describe("registration API", () => {
  it("creates an owner who can log in, and logs them in", async () => {
    const data = input();
    expect((await register({ ...data, email: data.email.toUpperCase() })).status).toBe(201);
    const { email, password } = data;
    expect(signIn).toHaveBeenCalledWith("credentials", { email, password, redirect: false });
    const user = await verifyCredentials({ email, password }, (e) => findUserForLogin(db, e));
    expect(user).toMatchObject({ name: "Ана", role: "owner" });
  });

  it("ignores fields that are not in the form", async () => {
    const data = input();
    await register({ ...data, automationLevel: 3, role: "employee", id: randomUUID() });
    const business = await db.business.findUniqueOrThrow({
      where: { slug: data.slug },
      include: { users: true },
    });
    expect(business.automationLevel).toBe(1);
    expect(business.users.map((u) => u.role)).toEqual(["owner"]);
  });

  it("refuses wrong input", async () => {
    const cases: [object, string[]][] = [
      [{ businessName: " " }, ["businessName"]],
      [{ slug: "" }, ["slug"]],
      [{ slug: "цвеќарница" }, ["slug"]],
      [{ slug: "roza/../x" }, ["slug"]],
      [{ slug: "-roza" }, ["slug"]],
      [{ slug: "a".repeat(41) }, ["slug"]],
      [{ ownerName: "" }, ["ownerName"]],
      [{ email: "ana" }, ["email"]],
      [{ password: "кратка", repeatPassword: "кратка" }, ["password"]],
      [{ repeatPassword: "друга-лозинка" }, ["repeatPassword"]],
    ];
    for (const [change, fields] of cases) {
      const response = await register({ ...input(), ...change });
      expect([change, response.status, await errorFields(response)]).toEqual([change, 400, fields]);
    }
    expect((await register(null)).status).toBe(400);
    expect(signIn).not.toHaveBeenCalled();
  });

  it("says when the address or the email is taken", async () => {
    const data = input();
    await register(data);
    signIn.mockClear();
    const response = await register(data);
    expect([response.status, await errorFields(response)]).toEqual([409, ["slug", "email"]]);
    expect(signIn).not.toHaveBeenCalled();
  });

  it("stops one address after 10 tries, but not others", async () => {
    const data = input();
    await register(data);
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push((await register(data, "same")).status);
    expect(statuses).toEqual([...Array<number>(10).fill(409), 429]);
    // Mistakes in the form do not count.
    expect((await register({ ...data, slug: "" }, "same")).status).toBe(400);
    expect((await register(data, "other")).status).toBe(409);
  });
});
