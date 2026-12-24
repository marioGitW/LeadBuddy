import { updateBusinessSettings } from "@leadbuddy/db";
import { ownerRoute, readBody } from "@/lib/api";
import { getDb } from "@/lib/db";
import { settingsSchema } from "@/lib/settings-schema";

/** Replaces the business settings. */
export const PUT = ownerRoute(async (user, request) => {
  const body = await readBody(request, settingsSchema);
  if ("response" in body) return body.response;

  await updateBusinessSettings(user.businessId, getDb(), body.data);
  return new Response(null, { status: 204 });
});
