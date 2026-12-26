import { mergeLeads } from "@leadbuddy/db";
import { apiError, readBody, routeId, userRoute } from "@/lib/api";
import { getDb } from "@/lib/db";
import { mergeLeadsSchema } from "@/lib/lead-schema";

/** Merges this lead with the one that has the username (PRD.md AC-O7). */
export const POST = userRoute<RouteContext<"/api/leads/[id]/merge">>(
  async (user, request, { params }) => {
    const id = await routeId(params);
    if (!id) return apiError(404, "Купувачот не постои.");
    const body = await readBody(request, mergeLeadsSchema);
    if ("response" in body) return body.response;

    const usernameError = (status: number, message: string) =>
      apiError(status, message, { username: message });
    switch (await mergeLeads(user.businessId, getDb(), id, body.data.username)) {
      case "merged":
        return new Response(null, { status: 204 });
      case "not_found":
        return apiError(404, "Купувачот не постои.");
      case "unknown_username":
        return usernameError(404, "Нема друг купувач со ова корисничко име.");
      case "both_from_instagram":
        return usernameError(409, "Двајцата коментирале, па се различни корисници на Instagram.");
    }
  },
);
