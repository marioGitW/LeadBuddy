import { setLeadStatus } from "@leadbuddy/db";
import { apiError, readBody, routeId, userRoute } from "@/lib/api";
import { getDb } from "@/lib/db";
import { leadStatusSchema } from "@/lib/lead-schema";

/** Changes the status of a lead. Owners and employees may do it. */
export const PATCH = userRoute<RouteContext<"/api/leads/[id]">>(
  async (user, request, { params }) => {
    const id = await routeId(params);
    if (!id) return apiError(404, "Купувачот не постои.");
    const body = await readBody(request, leadStatusSchema);
    if ("response" in body) return body.response;

    switch (await setLeadStatus(user.businessId, getDb(), id, body.data.status)) {
      case "saved":
        return new Response(null, { status: 204 });
      case "not_found":
        return apiError(404, "Купувачот не постои.");
      case "has_order":
        return apiError(409, "Купувачот има нарачка, па состојбата не може да се смени.");
    }
  },
);
