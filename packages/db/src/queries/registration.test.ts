import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "../client.ts";
import { registerBusiness } from "./registration.ts";

const db = createPrismaClient();
const run = randomUUID();
let next = 0;

const input = () => ({
  businessName: "Цвеќарница Роза",
  slug: `test-${run}-${++next}`,
  ownerName: "Ана",
  email: `test-${run}-${next}@demo.local`,
  passwordHash: "hash",
});

afterAll(async () => {
  await db.business.deleteMany({ where: { slug: { startsWith: `test-${run}` } } });
  await db.$disconnect();
});

describe("registerBusiness", () => {
  it("creates a business at level 1 with one owner", async () => {
    const data = input();
    expect(await registerBusiness(db, data)).toEqual({ status: "registered" });
    const business = await db.business.findUniqueOrThrow({
      where: { slug: data.slug },
      include: { users: true },
    });
    expect(business).toMatchObject({
      name: data.businessName,
      tone: "formal",
      automationLevel: 1,
      privateRepliesEnabled: false,
      testAccounts: [],
      users: [{ name: "Ана", email: data.email, role: "owner", passwordHash: "hash" }],
    });
  });

  it("says what is taken and leaves nothing half created", async () => {
    const first = input();
    await registerBusiness(db, first);
    const second = input();
    const taken = { status: "taken", slug: false, email: false };
    expect(await registerBusiness(db, { ...second, slug: first.slug })).toEqual({
      ...taken,
      slug: true,
    });
    expect(await registerBusiness(db, { ...second, email: first.email })).toEqual({
      ...taken,
      email: true,
    });
    expect(await registerBusiness(db, first)).toEqual({ ...taken, slug: true, email: true });
    expect(await db.business.count({ where: { slug: second.slug } })).toBe(0);
    expect(await db.user.count({ where: { email: second.email } })).toBe(0);
  });

  it("registers only one of two that want the same address at once", async () => {
    const { slug } = input();
    const results = await Promise.all(
      [1, 2, 3].map(() => registerBusiness(db, { ...input(), slug })),
    );
    expect(results.map((r) => r.status).sort()).toEqual(["registered", "taken", "taken"]);
  });
});
