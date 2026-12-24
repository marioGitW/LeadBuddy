import { answerComment, type CommentProblem, ignoreComment, markReplyFailed } from "@leadbuddy/db";
import { apiError, readBody, routeId, userRoute } from "@/lib/api";
import { commentActionSchema } from "@/lib/comment-schema";
import { getDb } from "@/lib/db";
import { logQueueError, queueReply } from "@/lib/queue";

function problemResponse(problem: CommentProblem): Response {
  switch (problem) {
    case "not_found":
      return apiError(404, "Коментарот не постои.");
    case "not_analyzed":
      return apiError(409, "Коментарот сѐ уште се анализира. Почекајте малку.");
    case "handled":
      return apiError(409, "Овој коментар е веќе обработен.");
  }
}

/** Replies to a comment, hides it or ignores it. Owners and employees may do it. */
export const POST = userRoute<RouteContext<"/api/comments/[id]">>(
  async (user, request, { params }) => {
    const id = await routeId(params);
    if (!id) return problemResponse("not_found");
    const body = await readBody(request, commentActionSchema);
    if ("response" in body) return body.response;

    const { businessId } = user;
    const input = body.data;
    if (input.action === "ignore") {
      const result = await ignoreComment(businessId, getDb(), id);
      return result === "ignored" ? new Response(null, { status: 204 }) : problemResponse(result);
    }

    const result = await answerComment(
      businessId,
      getDb(),
      user.id,
      id,
      input.action === "hide" ? { kind: "hide" } : { kind: "public_reply", text: input.text },
    );
    if ("problem" in result) return problemResponse(result.problem);

    const { replyId } = result;
    try {
      await queueReply({ businessId, replyId });
    } catch (error) {
      logQueueError("reply not queued", error, { businessId, replyId });
      await markReplyFailed(businessId, getDb(), replyId, "queue is not available");
      return apiError(503, "Испраќањето сега не работи. Обидете се повторно подоцна.");
    }
    // The worker sends it. The inbox shows the result.
    return new Response(null, { status: 202 });
  },
);
