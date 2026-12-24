import type { Attempt, JobContext } from "./context.ts";
import {
  errorMessage,
  getActiveAccount,
  markNeedsReconnectIfTokenInvalid,
  shouldRetry,
} from "./instagram-account.ts";
import type { JobPayloads } from "./names.ts";

/** Sends one approved or automatic public reply, or hides the comment. */
export async function sendReply(
  ctx: JobContext,
  { businessId, replyId }: JobPayloads["send-reply"],
  attempt: Attempt,
): Promise<void> {
  const log = ctx.log.child({ businessId, replyId });
  const reply = await ctx.db.reply.findFirst({
    where: { id: replyId, businessId },
    select: {
      id: true,
      kind: true,
      text: true,
      status: true,
      comment: { select: { id: true, igCommentId: true } },
    },
  });
  // Idempotent: a sent reply is never sent again. A failed one neither, because the user may
  // have sent another one since (a retry by pg-boss still has the status "pending").
  if (!reply || reply.status !== "pending") return;

  const account = await getActiveAccount(ctx, businessId);
  if (!account) {
    await ctx.db.reply.update({
      where: { id: replyId, businessId },
      data: { status: "failed", error: "Instagram account is not connected" },
    });
    return;
  }

  try {
    if (reply.kind === "hide") {
      await ctx.ig.hideComment(account.token, reply.comment.igCommentId);
      await ctx.db.$transaction([
        ctx.db.reply.update({
          where: { id: replyId, businessId },
          data: { status: "sent", sentAt: ctx.now(), error: null },
        }),
        ctx.db.comment.update({
          where: { id: reply.comment.id, businessId },
          data: { status: "hidden" },
        }),
      ]);
    } else {
      if (!reply.text) throw new Error("public reply without text");
      const sent = await ctx.ig.replyToComment(
        account.token,
        reply.comment.igCommentId,
        reply.text,
      );
      await ctx.db.$transaction([
        ctx.db.reply.update({
          where: { id: replyId, businessId },
          data: { status: "sent", sentAt: ctx.now(), igReplyId: sent.id, error: null },
        }),
        ctx.db.comment.update({
          where: { id: reply.comment.id, businessId },
          data: { status: "replied" },
        }),
      ]);
    }
    log.info({ kind: reply.kind }, "reply sent");
  } catch (error) {
    await markNeedsReconnectIfTokenInvalid(ctx, account, error);
    if (shouldRetry(error, attempt.isLast)) throw error;
    await ctx.db.reply.update({
      where: { id: replyId, businessId },
      data: { status: "failed", error: errorMessage(error) },
    });
    log.warn({ err: error }, "reply failed");
  }
}
