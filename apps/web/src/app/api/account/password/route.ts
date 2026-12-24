import { getPasswordHash, setPasswordHash } from "@leadbuddy/db";
import { apiError, readBody, userRoute } from "@/lib/api";
import { getDb } from "@/lib/db";
import { hashPassword, isPassword } from "@/lib/password";
import { ownPasswordSchema } from "@/lib/user-schema";

/** Changes the password of the logged-in user, who must know the current one. */
export const PUT = userRoute(async (user, request) => {
  const body = await readBody(request, ownPasswordSchema);
  if ("response" in body) return body.response;

  const { currentPassword, newPassword } = body.data;
  const hash = await getPasswordHash(user.businessId, getDb(), user.id);
  if (!hash || !(await isPassword(currentPassword, hash))) {
    return apiError(400, "Проверете ги означените полиња.", {
      currentPassword: "Сегашната лозинка не е точна.",
    });
  }
  await setPasswordHash(user.businessId, getDb(), user.id, await hashPassword(newPassword));
  return new Response(null, { status: 204 });
});
