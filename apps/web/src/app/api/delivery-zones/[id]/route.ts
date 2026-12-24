import { deleteDeliveryZone, saveDeliveryZone } from "@leadbuddy/db";
import { apiError, ownerRoute, readBody, routeId } from "@/lib/api";
import { getDb } from "@/lib/db";
import { deliveryZoneSchema } from "@/lib/knowledge-schema";

type Context = RouteContext<"/api/delivery-zones/[id]">;

const notFound = () => apiError(404, "Градот не постои.");

/** Changes a delivery zone. */
export const PUT = ownerRoute<Context>(async (user, request, { params }) => {
  const id = await routeId(params);
  if (!id) return notFound();
  const body = await readBody(request, deliveryZoneSchema);
  if ("response" in body) return body.response;

  const result = await saveDeliveryZone(user.businessId, getDb(), id, body.data);
  if (result === "not_found") return notFound();
  if (result === "duplicate") {
    return apiError(409, "Проверете ги означените полиња.", {
      city: "Овој град веќе го додадовте.",
    });
  }
  return new Response(null, { status: 204 });
});

/** Deletes a delivery zone. */
export const DELETE = ownerRoute<Context>(async (user, _request, { params }) => {
  const id = await routeId(params);
  const deleted = id !== null && (await deleteDeliveryZone(user.businessId, getDb(), id));
  return deleted ? new Response(null, { status: 204 }) : notFound();
});
