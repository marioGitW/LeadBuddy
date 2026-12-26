import type { JobContext } from "./context.ts";
import { getActiveAccount, markNeedsReconnectIfTokenInvalid } from "./instagram-account.ts";
import { JOB } from "./names.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Fetches new comments on posts from the last 30 days and queues them for analysis. */
export async function pollComments(ctx: JobContext): Promise<void> {
  // The worker loops over businesses and scopes everything to one business (DB.md section 6).
  const businesses = await ctx.db.business.findMany({
    where: { instagramAccount: { is: { status: "active" } } },
    select: { id: true },
  });

  for (const { id: businessId } of businesses) {
    const log = ctx.log.child({ businessId });
    const account = await getActiveAccount(ctx, businessId).catch((error: unknown) => {
      log.error({ err: error }, "instagram token could not be read");
      return null;
    });
    if (!account) continue;
    const accountId = account.id;
    if (ctx.skipNextPoll.delete(accountId)) {
      log.warn("skipping one comment poll, rate limit usage was above 80%");
      continue;
    }
    try {
      const posts = await ctx.db.post.findMany({
        where: {
          businessId,
          status: "published",
          archivedAt: null,
          igMediaId: { not: null },
          publishedAt: { gte: new Date(ctx.now().getTime() - 30 * DAY_MS) },
        },
        select: { id: true, igMediaId: true },
      });

      for (const post of posts) {
        const { comments, usagePercent } = await ctx.ig.listComments(
          account.token,
          post.igMediaId!,
        );
        if (usagePercent > 80) ctx.skipNextPoll.add(accountId);

        const fromBuyers = comments.filter((c) => c.fromId !== account.igUserId);
        if (fromBuyers.length > 0) {
          // ON CONFLICT DO NOTHING on ig_comment_id: each comment is stored once (AC-C1).
          await ctx.db.comment.createMany({
            data: fromBuyers.map((c) => ({
              businessId,
              postId: post.id,
              igCommentId: c.id,
              igUserId: c.fromId,
              username: c.fromUsername?.toLowerCase() ?? null,
              text: c.text,
              igCreatedAt: c.timestamp,
            })),
            skipDuplicates: true,
          });
        }
      }

      await ctx.db.instagramAccount.update({
        where: { id: accountId, businessId },
        data: { lastPolledAt: ctx.now() },
      });

      const pending = await ctx.db.comment.findMany({
        where: { businessId, status: "new" },
        select: { id: true },
      });
      for (const comment of pending) {
        await ctx.enqueue(
          JOB.analyzeComment,
          { businessId, commentId: comment.id },
          { singletonKey: comment.id },
        );
      }
      log.info({ posts: posts.length, queued: pending.length }, "comments polled");
    } catch (error) {
      // One account failing must not stop the others.
      if (!(await markNeedsReconnectIfTokenInvalid(ctx, account, error))) {
        log.error({ err: error }, "comment poll failed");
      }
    }
  }
}
