import type { Attempt, JobContext } from "./context.ts";
import {
  errorMessage,
  getActiveAccount,
  markNeedsReconnectIfTokenInvalid,
  shouldRetry,
} from "./instagram-account.ts";
import type { JobPayloads } from "./names.ts";

// PRD.md AC-O2 and AC-O10, in the tone from the business settings.
export const PRIVATE_REPLY_TEXT = {
  formal:
    "За нарачка пратете ни адреса, телефон и ден. Ви одговара автоматски асистент, а во секое време може да ве преземе човек од нашиот тим.",
  informal:
    "За нарачка прати ни адреса, телефон и ден. Ти одговара автоматски асистент, а во секое време може да те преземе човек од нашиот тим.",
} as const;

/** Sends the one private reply a tester gets after a buying comment. */
export async function sendPrivateReply(
  ctx: JobContext,
  { businessId, leadId, commentId }: JobPayloads["send-private-reply"],
  attempt: Attempt,
): Promise<void> {
  const log = ctx.log.child({ businessId, leadId });
  const [business, lead, comment] = await Promise.all([
    ctx.db.business.findUniqueOrThrow({
      where: { id: businessId },
      select: { tone: true, privateRepliesEnabled: true, testAccounts: true },
    }),
    ctx.db.lead.findFirst({
      where: { id: leadId, businessId },
      select: { username: true, privateReplySentAt: true },
    }),
    ctx.db.comment.findFirst({
      where: { id: commentId, businessId },
      select: { igCommentId: true },
    }),
  ]);
  if (!lead || !comment || lead.privateReplySentAt || !business.privateRepliesEnabled) return;

  // D4: with FEATURE_PUBLIC_DM off, only testers of this business get messages.
  const isTester =
    lead.username !== null && business.testAccounts.some((t) => t.toLowerCase() === lead.username);
  if (!isTester && !ctx.config.featurePublicDm) {
    log.warn("refusing private reply to a user who is not a tester");
    return;
  }

  const account = await getActiveAccount(ctx, businessId);
  if (!account) return;

  // Claim the one private reply, so two runs of this job cannot both send it.
  const claimed = await ctx.db.lead.updateMany({
    where: { id: leadId, businessId, privateReplySentAt: null },
    data: { privateReplySentAt: ctx.now() },
  });
  if (claimed.count === 0) return;

  const text = PRIVATE_REPLY_TEXT[business.tone];
  const message = await ctx.db.dmMessage.create({
    data: { businessId, leadId, direction: "outbound", text, status: "pending" },
    select: { id: true },
  });

  try {
    const sent = await ctx.ig.sendPrivateReply(
      account.token,
      account.igUserId,
      comment.igCommentId,
      text,
    );
    await ctx.db.dmMessage.update({
      where: { id: message.id, businessId },
      data: { status: "sent", igMessageId: sent.messageId, sentAt: ctx.now() },
    });
    await ctx.db.lead.update({ where: { id: leadId, businessId }, data: { status: "contacted" } });
    log.info("private reply sent");
  } catch (error) {
    await markNeedsReconnectIfTokenInvalid(ctx, account, error);
    await ctx.db.dmMessage.update({
      where: { id: message.id, businessId },
      data: { status: "failed" },
    });
    const retry = shouldRetry(error, attempt.isLast);
    if (retry) {
      // Release the claim so the retry can send it.
      await ctx.db.lead.update({
        where: { id: leadId, businessId },
        data: { privateReplySentAt: null },
      });
      throw error;
    }
    log.warn({ err: errorMessage(error) }, "private reply failed");
  }
}
