import { deleteKbRule, saveKbRule } from "@leadbuddy/db";
import { apiError, ownerRoute, readBody, routeId } from "@/lib/api";
import { getDb } from "@/lib/db";
import { kbRuleSchema } from "@/lib/knowledge-schema";

type Context = RouteContext<"/api/kb-rules/[id]">;

const notFound = () => apiError(404, "Записот не постои.");

/** Changes a question or a topic. */
export const PUT = ownerRoute<Context>(async (user, request, { params }) => {
  const id = await routeId(params);
  if (!id) return notFound();
  const body = await readBody(request, kbRuleSchema);
  if ("response" in body) return body.response;

  const updated = await saveKbRule(user.businessId, getDb(), id, body.data);
  return updated ? new Response(null, { status: 204 }) : notFound();
});

/** Deletes a question or a topic. */
export const DELETE = ownerRoute<Context>(async (user, _request, { params }) => {
  const id = await routeId(params);
  const deleted = id !== null && (await deleteKbRule(user.businessId, getDb(), id));
  return deleted ? new Response(null, { status: 204 }) : notFound();
});
