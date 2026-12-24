import { saveDeliveryZone } from "@leadbuddy/db";
import { apiError, ownerRoute, readBody } from "@/lib/api";
import { getDb } from "@/lib/db";
import { deliveryZoneSchema } from "@/lib/knowledge-schema";

/** Adds a delivery zone. */
export const POST = ownerRoute(async (user, request) => {
  const body = await readBody(request, deliveryZoneSchema);
  if ("response" in body) return body.response;

  const result = await saveDeliveryZone(user.businessId, getDb(), null, body.data);
  if (result === "duplicate") {
    return apiError(409, "Проверете ги означените полиња.", {
      city: "Овој град веќе го додадовте.",
    });
  }
  return new Response(null, { status: 201 });
});
