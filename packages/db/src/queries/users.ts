import type { UserRole } from "../generated/prisma/enums.ts";
import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";

/**
 * Login lookup. This is the only user query without a business filter, because the
 * business is not known before login. It returns the business ID for the session.
 */
export function findUserForLogin(db: PrismaClient, email: string) {
  return db.user.findUnique({
    where: { email: email.trim().toLowerCase() },
    select: { id: true, businessId: true, email: true, name: true, role: true, passwordHash: true },
  });
}

const userSelect = { id: true, businessId: true, email: true, name: true, role: true } as const;

/**
 * The logged-in user as stored now. The session keeps the role from login for weeks, so
 * access checks use this instead: a removed user or a changed role takes effect at once.
 */
export function findSessionUser(businessId: string, db: PrismaClient, userId: string) {
  return db.user.findFirst({ where: { id: userId, businessId }, select: userSelect });
}

export type UserInput = { name: string; email: string; role: UserRole };
export type UserDetails = UserInput & { id: string };

/** Users of one business, owners first. Never returns password hashes. */
export function listUsers(businessId: string, db: PrismaClient): Promise<UserDetails[]> {
  return db.user.findMany({
    where: { businessId },
    select: { id: true, name: true, email: true, role: true },
    orderBy: [{ role: "asc" }, { name: "asc" }, { id: "asc" }],
  });
}

export type ChangeUserResult =
  | "saved"
  /** The email is taken. Emails are unique in the whole installation. */
  | "duplicate"
  | "not_found"
  /** Owners cannot demote or delete themselves, so every business keeps an owner. */
  | "own_account"
  /** The acting user stopped being an owner in the meantime. */
  | "not_owner";

/**
 * Runs one change to the users of a business at a time, and only for a current owner.
 * Without this, two owners could demote each other at once and leave no owner.
 */
async function asOwner(
  businessId: string,
  db: PrismaClient,
  ownerId: string,
  change: (tx: Prisma.TransactionClient) => Promise<ChangeUserResult>,
): Promise<ChangeUserResult> {
  try {
    return await db.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM businesses WHERE id = ${businessId}::uuid FOR NO KEY UPDATE`;
      const owner = await tx.user.count({ where: { id: ownerId, businessId, role: "owner" } });
      return owner === 0 ? "not_owner" : change(tx);
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return "duplicate";
    }
    throw error;
  }
}

export function createUser(
  businessId: string,
  db: PrismaClient,
  ownerId: string,
  { name, email, role }: UserInput,
  passwordHash: string,
): Promise<ChangeUserResult> {
  return asOwner(businessId, db, ownerId, async (tx) => {
    await tx.user.create({ data: { businessId, name, email, role, passwordHash } });
    return "saved";
  });
}

/** Changes a user. The password stays the same when `passwordHash` is null. */
export function updateUser(
  businessId: string,
  db: PrismaClient,
  ownerId: string,
  userId: string,
  { name, email, role }: UserInput,
  passwordHash: string | null,
): Promise<ChangeUserResult> {
  return asOwner(businessId, db, ownerId, async (tx) => {
    if (userId === ownerId && role !== "owner") return "own_account";
    const updated = await tx.user.updateMany({
      where: { id: userId, businessId },
      data: { name, email, role, ...(passwordHash === null ? {} : { passwordHash }) },
    });
    return updated.count > 0 ? "saved" : "not_found";
  });
}

/** Replies the user has sent stay, without the name of the sender. */
export function deleteUser(
  businessId: string,
  db: PrismaClient,
  ownerId: string,
  userId: string,
): Promise<ChangeUserResult> {
  return asOwner(businessId, db, ownerId, async (tx) => {
    if (userId === ownerId) return "own_account";
    const deleted = await tx.user.deleteMany({ where: { id: userId, businessId } });
    return deleted.count > 0 ? "saved" : "not_found";
  });
}

/** For checking the current password before a user changes it. */
export async function getPasswordHash(
  businessId: string,
  db: PrismaClient,
  userId: string,
): Promise<string | null> {
  const user = await db.user.findFirst({
    where: { id: userId, businessId },
    select: { passwordHash: true },
  });
  return user?.passwordHash ?? null;
}

export async function setPasswordHash(
  businessId: string,
  db: PrismaClient,
  userId: string,
  passwordHash: string,
): Promise<void> {
  await db.user.updateMany({ where: { id: userId, businessId }, data: { passwordHash } });
}
