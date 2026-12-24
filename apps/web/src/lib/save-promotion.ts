import "server-only";
import { savePromotion } from "@leadbuddy/db";
import { type ApiError, apiError, readBody } from "@/lib/api";
import type { CurrentUser } from "@/lib/current-user";
import { getDb } from "@/lib/db";
import { promotionSchema } from "@/lib/knowledge-schema";

/** Shared by adding (`promotionId` is null) and changing a promotion. */
export async function savePromotionResponse(
  user: CurrentUser,
  request: Request,
  promotionId: string | null,
): Promise<Response> {
  const body = await readBody(request, promotionSchema);
  if ("response" in body) return body.response;

  const { promotion, replaceIds } = body.data;
  const result = await savePromotion(user.businessId, getDb(), promotionId, promotion, replaceIds);
  switch (result.status) {
    case "saved":
      return new Response(null, { status: promotionId === null ? 201 : 204 });
    case "not_found":
      return apiError(404, "Промоцијата не постои.");
    case "unknown_product":
      return apiError(400, "Проверете ги означените полиња.", {
        productId: "Производот не постои.",
      });
    case "overlap":
      // The form asks the owner, then sends the same request with `replaceIds`.
      return Response.json(
        {
          error: "Во овој период веќе има промоција.",
          overlaps: result.overlaps,
        } satisfies ApiError,
        { status: 409 },
      );
  }
}
