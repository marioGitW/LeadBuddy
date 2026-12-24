import { ownerRoute } from "@/lib/api";
import { savePromotionResponse } from "@/lib/save-promotion";

/** Adds a promotion. */
export const POST = ownerRoute((user, request) => savePromotionResponse(user, request, null));
