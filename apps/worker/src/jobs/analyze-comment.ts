import { BUYING_INTENTS, decideAutomation } from "../lib/automation.ts";
import type { JobContext } from "./context.ts";
import { JOB, type JobPayloads } from "./names.ts";

/** Runs the AI on one comment, stores the analysis, creates the lead and applies automation. */
export async function analyzeComment(
  ctx: JobContext,
  { businessId, commentId }: JobPayloads["analyze-comment"],
): Promise<void> {
  const log = ctx.log.child({ businessId, commentId });
  const comment = await ctx.db.comment.findFirst({
    where: { id: commentId, businessId },
    select: {
      id: true,
      text: true,
      postId: true,
      igUserId: true,
      username: true,
      analysis: { select: { id: true } },
    },
  });
  // Idempotent: a comment is analyzed once.
  if (!comment || comment.analysis) return;

  const business = await ctx.db.business.findUniqueOrThrow({
    where: { id: businessId },
    select: { automationLevel: true, privateRepliesEnabled: true, testAccounts: true },
  });

  const result = await ctx.ai.analyzeComment({ businessId, commentId, text: comment.text });

  if (!result.ok) {
    await ctx.db.$transaction([
      ctx.db.commentAnalysis.upsert({
        where: { commentId },
        create: {
          businessId,
          commentId,
          needsHuman: true,
          reason: result.reason,
          aiCallId: result.aiCallId,
        },
        update: {},
      }),
      ctx.db.comment.update({
        where: { id: commentId, businessId },
        data: { status: "waiting_human" },
      }),
    ]);
    log.info({ reason: result.reason }, "comment waits for a human");
    return;
  }

  const a = result.value;
  // Tenant safety: the product must belong to this business, else a human decides.
  let productId = a.productId;
  let needsHuman = a.needsHuman || a.intent === "complaint";
  let reason = a.reason;
  if (productId) {
    const owned = await ctx.db.product.count({ where: { id: productId, businessId } });
    if (owned === 0) {
      productId = null;
      needsHuman = true;
      reason = reason ?? "unknown product";
    }
  }

  const decision = decideAutomation({
    level: business.automationLevel,
    intent: a.intent,
    confidence: a.confidence,
    needsHuman,
    hasReply: Boolean(a.reply),
    threshold: ctx.config.autoReplyThreshold,
  });

  const isLead = BUYING_INTENTS.includes(a.intent);
  const username = comment.username?.toLowerCase() ?? null;

  const { replyId, lead } = await ctx.db.$transaction(async (tx) => {
    await tx.commentAnalysis.upsert({
      where: { commentId },
      create: {
        businessId,
        commentId,
        intent: a.intent,
        script: a.script,
        productId,
        variant: a.variant,
        city: a.city,
        confidence: a.confidence,
        needsHuman,
        reason,
        suggestedReply: a.reply,
        promptVersion: result.promptVersion,
        aiCallId: result.aiCallId,
      },
      update: {},
    });

    await tx.comment.update({
      where: { id: commentId, businessId },
      data: { status: needsHuman ? "waiting_human" : "analyzed" },
    });

    // At most one lead per Instagram user per business (AC-O1).
    const lead = isLead
      ? await tx.lead.upsert({
          where: { businessId_igScopedUserId: { businessId, igScopedUserId: comment.igUserId } },
          create: {
            businessId,
            igScopedUserId: comment.igUserId,
            username,
            firstCommentId: commentId,
            firstPostId: comment.postId,
          },
          update: {},
          select: { id: true, privateReplySentAt: true },
        })
      : null;

    let replyId: string | null = null;
    if (decision !== "wait") {
      const reply = await tx.reply.create({
        data: {
          businessId,
          commentId,
          kind: decision === "auto_hide" ? "hide" : "public_reply",
          mode: "auto",
          text: decision === "auto_hide" ? null : a.reply,
        },
        select: { id: true },
      });
      replyId = reply.id;
    }
    return { replyId, lead };
  });

  if (replyId) {
    await ctx.enqueue(JOB.sendReply, { businessId, replyId }, { singletonKey: replyId });
  }

  const isTester =
    username !== null && business.testAccounts.some((t) => t.toLowerCase() === username);
  if (lead && !lead.privateReplySentAt && business.privateRepliesEnabled && isTester) {
    await ctx.enqueue(
      JOB.sendPrivateReply,
      { businessId, leadId: lead.id, commentId },
      { singletonKey: lead.id },
    );
  }

  log.info({ intent: a.intent, decision, lead: Boolean(lead) }, "comment analyzed");
}
