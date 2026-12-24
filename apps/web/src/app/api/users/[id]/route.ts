import { deleteUser, updateUser } from "@leadbuddy/db";
import { apiError, ownerRoute, readBody, routeId } from "@/lib/api";
import { getDb } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { changeUserError } from "@/lib/user-response";
import { changedUserSchema } from "@/lib/user-schema";

type Context = RouteContext<"/api/users/[id]">;

/** Changes a user, and sets a new password when one is given. */
export const PUT = ownerRoute<Context>(async (owner, request, { params }) => {
  const id = await routeId(params);
  if (!id) return changeUserError("not_found");
  const body = await readBody(request, changedUserSchema);
  if ("response" in body) return body.response;

  const { password, ...user } = body.data;
  if (id === owner.id && password !== null) {
    // Their own password needs the current one: PUT /api/account/password.
    return apiError(400, "Својата лозинка сменете ја на страницата „Мојата сметка“.");
  }
  const hash = password === null ? null : await hashPassword(password);
  const result = await updateUser(owner.businessId, getDb(), owner.id, id, user, hash);
  return result === "saved" ? new Response(null, { status: 204 }) : changeUserError(result);
});

/** Deletes a user, who loses access at once. */
export const DELETE = ownerRoute<Context>(async (owner, _request, { params }) => {
  const id = await routeId(params);
  if (!id) return changeUserError("not_found");
  const result = await deleteUser(owner.businessId, getDb(), owner.id, id);
  return result === "saved" ? new Response(null, { status: 204 }) : changeUserError(result);
});
