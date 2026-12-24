import { deletePromotion } from "@leadbuddy/db";
import { apiError, ownerRoute, routeId } from "@/lib/api";
import { getDb } from "@/lib/db";
import { savePromotionResponse } from "@/lib/save-promotion";

type Context = RouteContext<"/api/promotions/[id]">;

const notFound = () => apiError(404, "Промоцијата не постои.");

/** Changes a promotion. */
export const PUT = ownerRoute<Context>(async (user, request, { params }) => {
  const id = await routeId(params);
  return id ? savePromotionResponse(user, request, id) : notFound();
});

/** Deletes a promotion. */
export const DELETE = ownerRoute<Context>(async (user, _request, { params }) => {
  const id = await routeId(params);
  const deleted = id !== null && (await deletePromotion(user.businessId, getDb(), id));
  return deleted ? new Response(null, { status: 204 }) : notFound();
});
