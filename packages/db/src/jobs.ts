// Job names and payloads (TECH.md section 7), shared by the web app and the worker. Every payload carries one businessId,
// and every handler scopes its queries to it (DB.md section 6).

export const JOB = {
  pollComments: "poll-comments",
  analyzeComment: "analyze-comment",
  sendReply: "send-reply",
  sendPrivateReply: "send-private-reply",
  pollMessages: "poll-messages",
  extractOrder: "extract-order",
  publishPost: "publish-post",
  refreshIgTokens: "refresh-ig-tokens",
  cleanupRetention: "cleanup-retention",
} as const;

export type JobName = (typeof JOB)[keyof typeof JOB];

export type JobPayloads = {
  "poll-comments": Record<string, never>;
  "analyze-comment": { businessId: string; commentId: string };
  "send-reply": { businessId: string; replyId: string };
  "send-private-reply": { businessId: string; leadId: string; commentId: string };
  "poll-messages": Record<string, never>;
  "extract-order": { businessId: string; dmMessageId: string };
  "publish-post": { businessId: string; postId: string };
  "refresh-ig-tokens": Record<string, never>;
  "cleanup-retention": Record<string, never>;
};
