import { setTimeout as sleep } from "node:timers/promises";
import type { Attempt, JobContext } from "./context.ts";
import {
  errorMessage,
  getActiveAccount,
  markNeedsReconnectIfTokenInvalid,
  shouldRetry,
} from "./instagram-account.ts";
import type { JobPayloads } from "./names.ts";

/** Publishes a scheduled post: containers, wait until ready, publish (TECH.md section 7). */
export async function publishPost(
  ctx: JobContext,
  { businessId, postId }: JobPayloads["publish-post"],
  attempt: Attempt,
): Promise<void> {
  const log = ctx.log.child({ businessId, postId });
  const post = await ctx.db.post.findFirst({
    where: { id: postId, businessId, archivedAt: null },
    select: {
      status: true,
      caption: true,
      media: { orderBy: { position: "asc" }, select: { mediaFile: { select: { path: true } } } },
    },
  });
  // Idempotent: only scheduled posts (or a retry of one being published) are published.
  if (!post || (post.status !== "scheduled" && post.status !== "publishing")) return;

  const fail = (error: string) =>
    ctx.db.post.update({ where: { id: postId, businessId }, data: { status: "failed", error } });

  const account = await getActiveAccount(ctx, businessId);
  if (!account) {
    await fail("Instagram account is not connected");
    return;
  }
  if (post.media.length === 0 || post.media.length > 10) {
    await fail("A post needs 1 to 10 images");
    return;
  }

  await ctx.db.post.update({
    where: { id: postId, businessId },
    data: { status: "publishing", error: null },
  });

  try {
    const imageUrls = post.media.map(
      (m) => new URL(`/uploads/${m.mediaFile.path}`, ctx.config.appPublicUrl).href,
    );

    let containerId: string;
    if (imageUrls.length === 1) {
      ({ id: containerId } = await ctx.ig.createImageContainer(account.token, account.igUserId, {
        imageUrl: imageUrls[0]!,
        caption: post.caption,
      }));
    } else {
      const children: string[] = [];
      for (const imageUrl of imageUrls) {
        const child = await ctx.ig.createImageContainer(account.token, account.igUserId, {
          imageUrl,
          isCarouselItem: true,
        });
        children.push(child.id);
      }
      ({ id: containerId } = await ctx.ig.createCarouselContainer(account.token, account.igUserId, {
        children,
        caption: post.caption,
      }));
    }

    const deadline = Date.now() + ctx.config.containerTimeoutMs;
    for (;;) {
      const status = await ctx.ig.getContainerStatus(account.token, containerId);
      if (status === "FINISHED") break;
      if (status === "ERROR" || status === "EXPIRED") {
        throw new Error(`Instagram container status ${status}`);
      }
      if (Date.now() > deadline) throw new Error("Instagram container was not ready in time");
      await sleep(ctx.config.containerPollMs);
    }

    const published = await ctx.ig.publish(account.token, account.igUserId, containerId);
    await ctx.db.post.update({
      where: { id: postId, businessId },
      data: {
        status: "published",
        publishedAt: ctx.now(),
        igMediaId: published.mediaId,
        permalink: published.permalink,
        error: null,
      },
    });
    log.info({ images: imageUrls.length }, "post published");
  } catch (error) {
    await markNeedsReconnectIfTokenInvalid(ctx, account, error);
    if (shouldRetry(error, attempt.isLast)) throw error;
    await fail(errorMessage(error));
    log.warn({ err: errorMessage(error) }, "post publishing failed");
  }
}
