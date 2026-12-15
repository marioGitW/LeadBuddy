import { analyzeComment } from "./analyze-comment.ts";
import { cleanupRetention } from "./cleanup-retention.ts";
import type { Attempt, JobContext } from "./context.ts";
import { extractOrder } from "./extract-order.ts";
import type { JobName, JobPayloads } from "./names.ts";
import { pollComments } from "./poll-comments.ts";
import { pollMessages } from "./poll-messages.ts";
import { publishPost } from "./publish-post.ts";
import { refreshIgTokens } from "./refresh-ig-tokens.ts";
import { sendPrivateReply } from "./send-private-reply.ts";
import { sendReply } from "./send-reply.ts";

export type Handler<N extends JobName> = (
  ctx: JobContext,
  data: JobPayloads[N],
  attempt: Attempt,
) => Promise<void>;

export const handlers: { [N in JobName]: Handler<N> } = {
  "poll-comments": (ctx) => pollComments(ctx),
  "analyze-comment": (ctx, data) => analyzeComment(ctx, data),
  "send-reply": sendReply,
  "send-private-reply": sendPrivateReply,
  "poll-messages": (ctx) => pollMessages(ctx),
  "extract-order": (ctx, data) => extractOrder(ctx, data),
  "publish-post": publishPost,
  "refresh-ig-tokens": (ctx) => refreshIgTokens(ctx),
  "cleanup-retention": (ctx) => cleanupRetention(ctx),
};
