import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createPrismaClient } from "../client.ts";
import {
  createUser,
  deleteUser,
  findSessionUser,
  getPasswordHash,
  listUsers,
  setPasswordHash,
  updateUser,
} from "./users.ts";

const db = createPrismaClient();
const businessIds: string[] = [];
let businessId = "";
let ownerId = "";

const email = () => `test-${randomUUID()}@demo.local`;

/** Every test starts with a new business that has one owner. */
async function newBusiness() {
  const id = randomUUID();
  businessIds.push(id);
  await db.business.create({ data: { id, name: "Тест бизнис", slug: `test-${id}` } });
  const owner = await db.user.create({
    data: { businessId: id, email: email(), name: "Сопственик", role: "owner", passwordHash: "x" },
  });
  return { id, ownerId: owner.id };
}

beforeEach(async () => {
  ({ id: businessId, ownerId } = await newBusiness());
});

afterAll(async () => {
  await db.business.deleteMany({ where: { id: { in: businessIds } } });
  await db.$disconnect();
});

async function add(role: "owner" | "employee", name = "Ана") {
  const input = { name, email: email(), role };
  expect(await createUser(businessId, db, ownerId, input, "hash")).toBe("saved");
  const user = (await listUsers(businessId, db)).find((u) => u.email === input.email)!;
  return { ...input, id: user.id };
}

describe("findSessionUser", () => {
  it("returns the current role, and nothing for a removed user or another business", async () => {
    const other = await newBusiness();
    expect((await findSessionUser(businessId, db, ownerId))?.role).toBe("owner");
    expect(await findSessionUser(other.id, db, ownerId)).toBeNull();

    const user = await add("employee");
    await updateUser(businessId, db, ownerId, user.id, { ...user, role: "owner" }, null);
    expect((await findSessionUser(businessId, db, user.id))?.role).toBe("owner");

    await deleteUser(businessId, db, ownerId, user.id);
    expect(await findSessionUser(businessId, db, user.id)).toBeNull();
  });
});

describe("users", () => {
  it("lists owners first and never the password hash", async () => {
    await add("employee", "Ана");
    await add("owner", "Борис");
    const users = await listUsers(businessId, db);
    expect(users.map((u) => u.name)).toEqual(["Борис", "Сопственик", "Ана"]);
    expect(Object.keys(users[0]!).sort()).toEqual(["email", "id", "name", "role"]);
  });

  it("keeps the password unless a new one is given", async () => {
    const user = await add("employee");
    await updateUser(businessId, db, ownerId, user.id, { ...user, name: "Ана Марија" }, null);
    expect(await getPasswordHash(businessId, db, user.id)).toBe("hash");
    await updateUser(businessId, db, ownerId, user.id, user, "new hash");
    expect(await getPasswordHash(businessId, db, user.id)).toBe("new hash");
    await setPasswordHash(businessId, db, user.id, "own hash");
    expect(await getPasswordHash(businessId, db, user.id)).toBe("own hash");
  });

  it("refuses an email that is used in any business", async () => {
    const other = await newBusiness();
    const [taken] = await listUsers(other.id, db);
    const input = { name: "Ана", email: taken!.email, role: "employee" } as const;
    expect(await createUser(businessId, db, ownerId, input, "hash")).toBe("duplicate");
    const user = await add("employee");
    expect(await updateUser(businessId, db, ownerId, user.id, input, null)).toBe("duplicate");
  });

  it("does not let an owner demote or delete themselves", async () => {
    await add("owner");
    const [self] = (await listUsers(businessId, db)).filter((u) => u.id === ownerId);
    const demoted = { ...self!, role: "employee" } as const;
    expect(await updateUser(businessId, db, ownerId, ownerId, demoted, null)).toBe("own_account");
    expect(await deleteUser(businessId, db, ownerId, ownerId)).toBe("own_account");
    expect(await updateUser(businessId, db, ownerId, ownerId, self!, null)).toBe("saved");
  });

  it("keeps one owner when two owners remove each other at the same time", async () => {
    for (let i = 0; i < 5; i++) {
      const second = await add("owner");
      const first = (await listUsers(businessId, db)).find((u) => u.id === ownerId)!;
      const results = await Promise.all([
        updateUser(businessId, db, ownerId, second.id, { ...second, role: "employee" }, null),
        updateUser(businessId, db, second.id, ownerId, { ...first, role: "employee" }, null),
      ]);
      expect([...results].sort()).toEqual(["not_owner", "saved"]);
      const owners = (await listUsers(businessId, db)).filter((u) => u.role === "owner");
      expect(owners).toHaveLength(1);
      ownerId = owners[0]!.id;
    }
  });

  it("changes nothing for an employee or an owner of another business", async () => {
    const employee = await add("employee");
    const other = await newBusiness();
    const before = await listUsers(businessId, db);
    const input = { name: "Туѓ", email: email(), role: "owner" } as const;

    expect(await createUser(businessId, db, employee.id, input, "x")).toBe("not_owner");
    expect(await createUser(businessId, db, other.ownerId, input, "x")).toBe("not_owner");
    for (const change of [
      updateUser(other.id, db, other.ownerId, employee.id, input, "x"),
      deleteUser(other.id, db, other.ownerId, employee.id),
    ]) {
      expect(await change).toBe("not_found");
    }
    await setPasswordHash(other.id, db, employee.id, "stolen");
    expect(await getPasswordHash(other.id, db, employee.id)).toBeNull();
    expect(await getPasswordHash(businessId, db, employee.id)).toBe("hash");
    expect(await listUsers(businessId, db)).toEqual(before);
  });
});
