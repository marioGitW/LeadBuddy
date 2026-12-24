import type { PrismaClient } from "../generated/prisma/client.ts";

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

/**
 * The logged-in user as stored now. The session keeps the role from login for weeks, so
 * access checks use this instead: a removed user or a changed role takes effect at once.
 */
export function findSessionUser(businessId: string, db: PrismaClient, userId: string) {
  return db.user.findFirst({
    where: { id: userId, businessId },
    select: { id: true, businessId: true, email: true, name: true, role: true },
  });
}
