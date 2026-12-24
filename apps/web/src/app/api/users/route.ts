import { createUser } from "@leadbuddy/db";
import { ownerRoute, readBody } from "@/lib/api";
import { getDb } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { changeUserError } from "@/lib/user-response";
import { newUserSchema } from "@/lib/user-schema";

/** Adds a user to the owner's business. The owner passes the password on. */
export const POST = ownerRoute(async (owner, request) => {
  const body = await readBody(request, newUserSchema);
  if ("response" in body) return body.response;

  const { password, ...user } = body.data;
  const hash = await hashPassword(password);
  const result = await createUser(owner.businessId, getDb(), owner.id, user, hash);
  return result === "saved" ? new Response(null, { status: 201 }) : changeUserError(result);
});
