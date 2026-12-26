// Integration tests for the job handlers against the real Postgres, with Instagram and the AI
// faked. Each run creates its own business and deletes it at the end (cascade).

import { randomBytes, randomUUID } from "node:crypto";
import { createPrismaClient, encryptToken } from "@leadbuddy/db";
import { pino } from "pino";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { WorkerConfig } from "../config.ts";
import { MockAiClient } from "../mocks/ai.ts";
import { MockInstagramClient } from "../mocks/instagram.ts";
import type { AiClient, CommentAnalysis } from "../ports/ai.ts";
import { type IgComment, InstagramApiError } from "../ports/instagram.ts";
import { analyzeComment } from "./analyze-comment.ts";
import { cleanupRetention } from "./cleanup-retention.ts";
import type { JobContext } from "./context.ts";
import type { JobName } from "./names.ts";
import { pollComments } from "./poll-comments.ts";
import { publishPost } from "./publish-post.ts";
import { refreshIgTokens } from "./refresh-ig-tokens.ts";
import { sendPrivateReply } from "./send-private-reply.ts";
import { sendReply } from "./send-reply.ts";

const db = createPrismaClient();
const log = pino({ level: "silent" });
const key = randomBytes(32).toString("base64");
const config: WorkerConfig = {
  databaseUrl: process.env.DATABASE_URL ?? "",
  logLevel: "info",
  appPublicUrl: "https://example.trycloudflare.com",
  tokenEncryptionKey: key,
  pollIntervalMinutes: 2,
  autoReplyThreshold: 0.85,
  featurePublicDm: false,
  containerPollMs: 1,
  containerTimeoutMs: 1000,
};

const businessId = randomUUID();
const otherBusinessId = randomUUID();
const ownIgUserId = `test_own_${businessId}`;
const tester = "test_tester";
const firstTry = { isLast: false };
const lastTry = { isLast: true };

class FakeInstagram extends MockInstagramClient {
  comments: IgComment[] = [];
  usagePercent = 0;
  calls: string[] = [];
  failRefresh = false;
  constructor() {
    super(log);
  }
  override async listComments() {
    return { comments: this.comments, usagePercent: this.usagePercent };
  }
  override async replyToComment(token: string, commentId: string, text: string) {
    this.calls.push(`reply:${commentId}`);
    return super.replyToComment(token, commentId, text);
  }
  override async sendPrivateReply(
    token: string,
    igUserId: string,
    commentId: string,
    text: string,
  ) {
    this.calls.push(`private:${commentId}`);
    return super.sendPrivateReply(token, igUserId, commentId, text);
  }
  override async createCarouselContainer(
    token: string,
    igUserId: string,
    input: { children: string[]; caption: string },
  ) {
    this.calls.push(`carousel:${input.children.length}`);
    return super.createCarouselContainer(token, igUserId, input);
  }
  override async refreshToken(token: string) {
    if (this.failRefresh) throw new InstagramApiError("Invalid OAuth access token", 400, 190);
    return { accessToken: `${token}-refreshed`, expiresInSeconds: 3600 };
  }
}

function fakeAi(analysis: Partial<CommentAnalysis>): AiClient {
  return {
    analyzeComment: async () => ({
      ok: true,
      promptVersion: "comment-analysis@test",
      aiCallId: null,
      value: {
        intent: "price",
        script: "latin",
        productId: null,
        variant: null,
        city: null,
        confidence: 0.95,
        needsHuman: false,
        reason: null,
        reply: "Здраво! Цената е 1.080 ден.",
        ...analysis,
      },
    }),
    extractOrder: async () => ({ ok: false, reason: "ai_not_configured", aiCallId: null }),
  };
}

let ig: FakeInstagram;
let enqueued: { name: JobName; data: unknown }[];

function context(ai: AiClient = new MockAiClient()): JobContext {
  return {
    db,
    ig,
    ai,
    log,
    config,
    enqueue: async (name, data) => {
      enqueued.push({ name, data });
    },
    skipNextPoll: new Set(),
    now: () => new Date(),
  };
}

const postId = randomUUID();

beforeAll(async () => {
  await db.business.create({
    data: {
      id: businessId,
      name: "Тест бизнис",
      slug: `test-${businessId}`,
      privateRepliesEnabled: true,
      testAccounts: [tester],
      instagramAccount: {
        create: {
          igUserId: ownIgUserId,
          username: "test_shop",
          accessTokenEnc: encryptToken("IGAA-test-token", key),
          tokenExpiresAt: new Date(Date.now() + 50 * 86400_000),
          tokenRefreshedAt: new Date(Date.now() - 10 * 86400_000),
        },
      },
      posts: {
        create: {
          id: postId,
          caption: "Тест",
          status: "published",
          publishedAt: new Date(),
          igMediaId: `test_media_${businessId}`,
        },
      },
    },
  });
  await db.business.create({
    data: {
      id: otherBusinessId,
      name: "Друг бизнис",
      slug: `test-${otherBusinessId}`,
      products: { create: { name: "Туѓ производ", price: 100 } },
    },
  });
});

afterAll(async () => {
  await db.business.deleteMany({ where: { id: { in: [businessId, otherBusinessId] } } });
  await db.$disconnect();
});

beforeEach(() => {
  ig = new FakeInstagram();
  enqueued = [];
});

let n = 0;
async function newComment(username: string, text = "kolku cini?") {
  n++;
  return db.comment.create({
    data: {
      businessId,
      postId,
      igCommentId: `test_${businessId}_${n}`,
      igUserId: `test_user_${username}`,
      username,
      text,
      igCreatedAt: new Date(),
    },
  });
}

describe("poll-comments", () => {
  it("stores each comment once, skips our own and queues analysis", async () => {
    ig.comments = [
      {
        id: `poll_${businessId}_1`,
        text: "колку чини?",
        timestamp: new Date(),
        fromId: "u1",
        fromUsername: "Buyer_One",
      },
      {
        id: `poll_${businessId}_2`,
        text: "Ви благодариме",
        timestamp: new Date(),
        fromId: ownIgUserId,
        fromUsername: "test_shop",
      },
    ];
    await pollComments(context());
    await pollComments(context());

    const stored = await db.comment.findMany({
      where: { businessId, igCommentId: { startsWith: "poll_" } },
    });
    expect(stored).toHaveLength(1);
    expect(stored[0]?.username).toBe("buyer_one");
    expect(enqueued.filter((j) => j.name === "analyze-comment").length).toBeGreaterThanOrEqual(1);
  });

  it("skips the next cycle when rate limit usage is above 80%", async () => {
    ig.usagePercent = 90;
    const ctx = context();
    await pollComments(ctx);
    expect(ctx.skipNextPoll.size).toBe(1);
  });
});

describe("analyze-comment", () => {
  it("sends every comment to a human while the AI is not configured", async () => {
    const comment = await newComment("buyer_mock");
    await analyzeComment(context(), { businessId, commentId: comment.id });
    await analyzeComment(context(), { businessId, commentId: comment.id });

    const analysis = await db.commentAnalysis.findUniqueOrThrow({
      where: { commentId: comment.id },
    });
    expect(analysis.needsHuman).toBe(true);
    expect(analysis.reason).toBe("ai_not_configured");
    expect((await db.comment.findUniqueOrThrow({ where: { id: comment.id } })).status).toBe(
      "waiting_human",
    );
  });

  it("creates one lead per user and sends nothing at level 1", async () => {
    const first = await newComment("buyer_two");
    const second = await newComment("buyer_two", "a dostava?");
    await analyzeComment(context(fakeAi({})), { businessId, commentId: first.id });
    await analyzeComment(context(fakeAi({ intent: "delivery" })), {
      businessId,
      commentId: second.id,
    });

    const leads = await db.lead.findMany({
      where: { businessId, igScopedUserId: "test_user_buyer_two" },
    });
    expect(leads).toHaveLength(1);
    expect(leads[0]?.firstCommentId).toBe(first.id);
    expect(await db.reply.count({ where: { commentId: { in: [first.id, second.id] } } })).toBe(0);
    expect(enqueued).toHaveLength(0);
  });

  it("uses the lead from the order page when the same buyer comments", async () => {
    const lead = await db.lead.create({
      data: { businessId, username: "buyer_ordered", status: "ordered" },
    });
    const comment = await newComment("Buyer_Ordered");
    await analyzeComment(context(fakeAi({})), { businessId, commentId: comment.id });

    const leads = await db.lead.findMany({ where: { businessId, username: "buyer_ordered" } });
    expect(leads).toHaveLength(1);
    expect(leads[0]).toMatchObject({
      id: lead.id,
      igScopedUserId: "test_user_Buyer_Ordered",
      firstCommentId: comment.id,
      firstPostId: postId,
      status: "ordered",
    });
  });

  it("queues the private reply for a tester", async () => {
    const comment = await newComment(tester);
    await analyzeComment(context(fakeAi({})), { businessId, commentId: comment.id });
    expect(enqueued.map((j) => j.name)).toEqual(["send-private-reply"]);
  });

  it("does not trust a product from another business", async () => {
    const foreign = await db.product.findFirstOrThrow({ where: { businessId: otherBusinessId } });
    const comment = await newComment("buyer_three");
    await analyzeComment(context(fakeAi({ productId: foreign.id })), {
      businessId,
      commentId: comment.id,
    });
    const analysis = await db.commentAnalysis.findUniqueOrThrow({
      where: { commentId: comment.id },
    });
    expect(analysis.productId).toBeNull();
    expect(analysis.needsHuman).toBe(true);
  });

  describe("at level 3", () => {
    beforeAll(() =>
      db.business.update({ where: { id: businessId }, data: { automationLevel: 3 } }),
    );
    afterAll(() => db.business.update({ where: { id: businessId }, data: { automationLevel: 1 } }));

    it("replies automatically at high confidence", async () => {
      const comment = await newComment("buyer_four");
      await analyzeComment(context(fakeAi({})), { businessId, commentId: comment.id });
      const reply = await db.reply.findFirstOrThrow({ where: { commentId: comment.id } });
      expect(reply.mode).toBe("auto");
      expect(enqueued).toEqual([{ name: "send-reply", data: { businessId, replyId: reply.id } }]);
    });

    it("still sends a complaint to a human", async () => {
      const comment = await newComment("buyer_five", "лоша услуга");
      await analyzeComment(context(fakeAi({ intent: "complaint", confidence: 0.99 })), {
        businessId,
        commentId: comment.id,
      });
      expect(await db.reply.count({ where: { commentId: comment.id } })).toBe(0);
      expect((await db.comment.findUniqueOrThrow({ where: { id: comment.id } })).status).toBe(
        "waiting_human",
      );
    });
  });
});

describe("send-reply", () => {
  it("sends a reply once", async () => {
    const comment = await newComment("buyer_six");
    const reply = await db.reply.create({
      data: {
        businessId,
        commentId: comment.id,
        kind: "public_reply",
        mode: "manual",
        text: "Здраво!",
      },
    });
    await sendReply(context(), { businessId, replyId: reply.id }, firstTry);
    await sendReply(context(), { businessId, replyId: reply.id }, firstTry);

    expect(ig.calls.filter((c) => c.startsWith("reply:"))).toHaveLength(1);
    expect((await db.reply.findUniqueOrThrow({ where: { id: reply.id } })).status).toBe("sent");
    expect((await db.comment.findUniqueOrThrow({ where: { id: comment.id } })).status).toBe(
      "replied",
    );
  });

  it("retries a rate limit, but marks it failed on the last attempt", async () => {
    const comment = await newComment("buyer_seven");
    const reply = await db.reply.create({
      data: {
        businessId,
        commentId: comment.id,
        kind: "public_reply",
        mode: "manual",
        text: "Здраво!",
      },
    });
    ig.replyToComment = async () => {
      throw new InstagramApiError("rate limited", 429);
    };
    await expect(
      sendReply(context(), { businessId, replyId: reply.id }, firstTry),
    ).rejects.toThrow();
    await sendReply(context(), { businessId, replyId: reply.id }, lastTry);
    expect((await db.reply.findUniqueOrThrow({ where: { id: reply.id } })).status).toBe("failed");

    // A late job must not send it, because the user may have sent another reply since.
    ig = new FakeInstagram();
    await sendReply(context(), { businessId, replyId: reply.id }, firstTry);
    expect(ig.calls).toEqual([]);
  });
});

describe("send-private-reply", () => {
  async function leadFor(username: string) {
    const comment = await newComment(username);
    const lead = await db.lead.create({
      data: { businessId, igScopedUserId: comment.igUserId, username, firstCommentId: comment.id },
    });
    return { comment, lead };
  }

  it("sends exactly one private reply to a tester", async () => {
    const { comment, lead } = await leadFor("test_tester_2");
    await db.business.update({
      where: { id: businessId },
      data: { testAccounts: [tester, "test_tester_2"] },
    });
    const data = { businessId, leadId: lead.id, commentId: comment.id };
    await sendPrivateReply(context(), data, firstTry);
    await sendPrivateReply(context(), data, firstTry);

    expect(ig.calls.filter((c) => c.startsWith("private:"))).toHaveLength(1);
    const messages = await db.dmMessage.findMany({ where: { leadId: lead.id } });
    expect(messages).toHaveLength(1);
    expect(messages[0]?.text).toContain("За нарачка пратете ни адреса, телефон и ден");
  });

  it("refuses anyone who is not a tester", async () => {
    const { comment, lead } = await leadFor("not_a_tester");
    await sendPrivateReply(
      context(),
      { businessId, leadId: lead.id, commentId: comment.id },
      firstTry,
    );
    expect(ig.calls).toHaveLength(0);
    expect(await db.dmMessage.count({ where: { leadId: lead.id } })).toBe(0);
  });
});

describe("publish-post", () => {
  it("publishes a scheduled carousel once", async () => {
    const files = await Promise.all(
      [0, 1].map((i) =>
        db.mediaFile.create({
          data: { businessId, path: `test/${i}.jpg`, width: 1080, height: 1350, bytes: 1000 },
        }),
      ),
    );
    const post = await db.post.create({
      data: {
        businessId,
        caption: "Нов букет",
        status: "scheduled",
        scheduledAt: new Date(),
        media: { create: files.map((f, i) => ({ businessId, mediaFileId: f.id, position: i })) },
      },
    });
    await publishPost(context(), { businessId, postId: post.id }, firstTry);
    await publishPost(context(), { businessId, postId: post.id }, firstTry);

    const published = await db.post.findUniqueOrThrow({ where: { id: post.id } });
    expect(published.status).toBe("published");
    expect(published.igMediaId).toMatch(/^mock_media_/);
    expect(ig.calls.filter((c) => c.startsWith("carousel:"))).toEqual(["carousel:2"]);
  });
});

describe("refresh-ig-tokens", () => {
  it("refreshes old tokens and marks invalid ones for reconnect", async () => {
    await refreshIgTokens(context());
    const refreshed = await db.instagramAccount.findUniqueOrThrow({ where: { businessId } });
    expect(Date.now() - refreshed.tokenRefreshedAt.getTime()).toBeLessThan(60_000);

    await db.instagramAccount.update({
      where: { businessId },
      data: { tokenRefreshedAt: new Date(Date.now() - 8 * 86400_000) },
    });
    ig.failRefresh = true;
    await refreshIgTokens(context());
    const failed = await db.instagramAccount.findUniqueOrThrow({ where: { businessId } });
    expect(failed.status).toBe("needs_reconnect");
  });
});

describe("cleanup-retention", () => {
  it("deletes comments older than 12 months and keeps new ones", async () => {
    const old = await newComment("buyer_old");
    await db.comment.update({
      where: { id: old.id },
      data: { createdAt: new Date(Date.now() - 400 * 86400_000) },
    });
    const fresh = await newComment("buyer_fresh");
    await cleanupRetention(context());
    expect(await db.comment.count({ where: { id: old.id } })).toBe(0);
    expect(await db.comment.count({ where: { id: fresh.id } })).toBe(1);
  });
});
