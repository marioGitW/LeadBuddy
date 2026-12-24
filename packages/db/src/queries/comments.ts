import type { Prisma, PrismaClient } from "../generated/prisma/client.ts";
import type {
  CommentStatus,
  Intent,
  ReplyKind,
  ReplyMode,
  SendStatus,
} from "../generated/prisma/enums.ts";

/** Tabs of the inbox. A comment waits until its reply is really sent, not only approved. */
export const INBOX_TABS = {
  waiting: ["new", "analyzed", "waiting_human"],
  replied: ["replied"],
  hidden: ["hidden"],
  ignored: ["ignored"],
} satisfies Record<string, CommentStatus[]>;

export type InboxTab = keyof typeof INBOX_TABS;

export const INBOX_PAGE_SIZE = 30;

export type InboxComment = {
  id: string;
  username: string | null;
  text: string;
  igCreatedAt: Date;
  status: CommentStatus;
  post: { caption: string; permalink: string | null };
  /** Null while the comment waits for the AI. */
  analysis: {
    intent: Intent | null;
    productName: string | null;
    variant: string | null;
    city: string | null;
    confidence: number | null;
    needsHuman: boolean;
    reason: string | null;
    suggestedReply: string | null;
  } | null;
  /** The last reply or hide, also when it failed. */
  reply: {
    id: string;
    kind: ReplyKind;
    mode: ReplyMode;
    text: string | null;
    status: SendStatus;
    error: string | null;
    sentAt: Date | null;
    /** Null for automatic replies and for users who were deleted. */
    sentByName: string | null;
  } | null;
};

/** One page of a tab, newest comments first. Pages start at 1. */
export async function listInboxComments(
  businessId: string,
  db: PrismaClient,
  tab: InboxTab,
  page: number,
): Promise<{ comments: InboxComment[]; hasMore: boolean }> {
  const rows = await db.comment.findMany({
    where: { businessId, status: { in: INBOX_TABS[tab] } },
    orderBy: [{ igCreatedAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * INBOX_PAGE_SIZE,
    take: INBOX_PAGE_SIZE + 1,
    select: {
      id: true,
      username: true,
      text: true,
      igCreatedAt: true,
      status: true,
      post: { select: { caption: true, permalink: true } },
      analysis: {
        select: {
          intent: true,
          product: { select: { name: true } },
          variant: true,
          city: true,
          confidence: true,
          needsHuman: true,
          reason: true,
          suggestedReply: true,
        },
      },
      replies: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 1,
        select: {
          id: true,
          kind: true,
          mode: true,
          text: true,
          status: true,
          error: true,
          sentAt: true,
          sentBy: { select: { name: true } },
        },
      },
    },
  });

  const comments = rows.slice(0, INBOX_PAGE_SIZE).map(({ analysis, replies, ...comment }) => {
    const reply = replies[0];
    return {
      ...comment,
      analysis: analysis && {
        ...analysis,
        productName: analysis.product?.name ?? null,
        confidence: analysis.confidence?.toNumber() ?? null,
      },
      reply: reply ? { ...reply, sentByName: reply.sentBy?.name ?? null } : null,
    };
  });
  return { comments, hasMore: rows.length > INBOX_PAGE_SIZE };
}

/** How many comments each tab has. */
export async function countInboxComments(
  businessId: string,
  db: PrismaClient,
): Promise<Record<InboxTab, number>> {
  const rows = await db.comment.groupBy({
    by: ["status"],
    where: { businessId },
    _count: { _all: true },
  });
  const count = (tab: InboxTab) =>
    rows
      .filter((row) => (INBOX_TABS[tab] as CommentStatus[]).includes(row.status))
      .reduce((sum, row) => sum + row._count._all, 0);
  return {
    waiting: count("waiting"),
    replied: count("replied"),
    hidden: count("hidden"),
    ignored: count("ignored"),
  };
}

export type CommentProblem =
  | "not_found"
  /** The AI has not finished, so an automatic reply may still be on its way. */
  | "not_analyzed"
  /** Someone else, or the automation, already replied to it or hid it. */
  | "handled";

/**
 * Locks a comment and checks that a user may still act on it. The lock makes two users who
 * click at the same time wait for each other, so a buyer never gets two replies.
 */
async function lockOpenComment(
  businessId: string,
  tx: Prisma.TransactionClient,
  commentId: string,
): Promise<{ needsHuman: boolean } | CommentProblem> {
  await tx.$queryRaw`
    SELECT id FROM comments
    WHERE id = ${commentId}::uuid AND business_id = ${businessId}::uuid FOR UPDATE`;
  const comment = await tx.comment.findFirst({
    where: { id: commentId, businessId },
    select: {
      status: true,
      analysis: { select: { needsHuman: true } },
      _count: { select: { replies: { where: { status: { in: ["pending", "sent"] } } } } },
    },
  });
  if (!comment) return "not_found";
  if (comment.status === "new") return "not_analyzed";
  // Instagram does not accept replies to hidden comments.
  const isDone = comment.status === "replied" || comment.status === "hidden";
  if (isDone || comment._count.replies > 0) return "handled";
  return { needsHuman: comment.analysis?.needsHuman ?? true };
}

export type AnswerInput = { kind: "public_reply"; text: string } | { kind: "hide" };

/**
 * Stores what a user decided for a comment. The caller then queues `send-reply` with the
 * returned ID. The comment changes its status only after Instagram accepts the reply.
 */
export function answerComment(
  businessId: string,
  db: PrismaClient,
  userId: string,
  commentId: string,
  input: AnswerInput,
): Promise<{ replyId: string } | { problem: CommentProblem }> {
  return db.$transaction(async (tx) => {
    const comment = await lockOpenComment(businessId, tx, commentId);
    if (typeof comment === "string") return { problem: comment };
    const reply = await tx.reply.create({
      data: {
        businessId,
        commentId,
        kind: input.kind,
        mode: "manual",
        text: input.kind === "hide" ? null : input.text,
        sentByUserId: userId,
      },
      select: { id: true },
    });
    // An ignored comment goes back to the waiting ones, so a failed reply is not overlooked.
    await tx.comment.update({
      where: { id: commentId, businessId },
      data: { status: comment.needsHuman ? "waiting_human" : "analyzed" },
    });
    return { replyId: reply.id };
  });
}

/** Marks a reply that could not be queued, so the user can try again. */
export async function markReplyFailed(
  businessId: string,
  db: PrismaClient,
  replyId: string,
  error: string,
): Promise<void> {
  await db.reply.updateMany({
    where: { id: replyId, businessId, status: "pending" },
    data: { status: "failed", error },
  });
}

/** Takes a comment out of the waiting ones without telling Instagram. */
export function ignoreComment(
  businessId: string,
  db: PrismaClient,
  commentId: string,
): Promise<"ignored" | CommentProblem> {
  return db.$transaction(async (tx) => {
    const comment = await lockOpenComment(businessId, tx, commentId);
    if (typeof comment === "string") return comment;
    await tx.comment.update({
      where: { id: commentId, businessId },
      data: { status: "ignored" },
    });
    return "ignored";
  });
}
