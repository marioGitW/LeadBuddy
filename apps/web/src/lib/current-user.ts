import "server-only";
import { findSessionUser } from "@leadbuddy/db";
import { forbidden, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/auth";
import { getDb } from "@/lib/db";
import type { Role } from "@/types/next-auth";

export type CurrentUser = {
  id: string;
  businessId: string;
  email: string;
  name: string;
  role: Role;
};

/**
 * The logged-in user with the role stored in the database now, or null. The role in the
 * session is from login time, so it must not be used for access checks.
 * `cache` makes the layout and the page of one request share one query.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth();
  if (!session?.user?.businessId) return null;
  return findSessionUser(session.user.businessId, getDb(), session.user.id);
});

/** For dashboard pages: the current user, or a redirect to the login page. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** For owner-only pages: the owner, or status 403 with `dashboard/forbidden.tsx` (AC-S7). */
export async function requireOwner(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "owner") forbidden();
  return user;
}
