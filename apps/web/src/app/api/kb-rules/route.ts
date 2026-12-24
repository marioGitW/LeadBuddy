import { saveKbRule } from "@leadbuddy/db";
import { ownerRoute, readBody } from "@/lib/api";
import { getDb } from "@/lib/db";
import { kbRuleSchema } from "@/lib/knowledge-schema";

/** Adds a question with an answer, or a topic that always goes to a human. */
export const POST = ownerRoute(async (user, request) => {
  const body = await readBody(request, kbRuleSchema);
  if ("response" in body) return body.response;

  await saveKbRule(user.businessId, getDb(), null, body.data);
  return new Response(null, { status: 201 });
});
