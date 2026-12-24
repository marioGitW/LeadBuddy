import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "../client.ts";
import type { CommentStatus } from "../generated/prisma/enums.ts";
import {
  answerComment,
  countInboxComments,
  ignoreComment,
  INBOX_PAGE_SIZE,
  listInboxComments,
  markReplyFailed,
} from "./comments.ts";
import { getDashboardSummary } from "./dashboard.ts";

const db = createPrismaClient();
const businessIds: string[] = [];

async function newBusiness() {
  const id = randomUUID();
  businessIds.push(id);
  const business = await db.business.create({
    data: {
      id,
      name: "Тест бизнис",
      slug: `test-${id}`,
      users: {
        create: {
          email: `test-${id}@demo.local`,
          name: "Ана",
          role: "employee",
          passwordHash: "x",
        },
      },
      products: { create: { name: "Букет 15 рози", price: 1080 } },
      posts: { create: { caption: "Нова објава", status: "published" } },
    },
    include: { users: true, products: true, posts: true },
  });
  return {
    id,
    userId: business.users[0]!.id,
    productId: business.products[0]!.id,
    postId: business.posts[0]!.id,
  };
}
type Business = Awaited<ReturnType<typeof newBusiness>>;

let business: Business;
let other: Business;
let minute = 0;

async function newComment(status: CommentStatus = "analyzed", owner = business) {
  const id = randomUUID();
  await db.comment.create({
    data: {
      id,
      businessId: owner.id,
      postId: owner.postId,
      igCommentId: `test_${id}`,
      igUserId: "test_user",
      username: "kupuvac",
      text: "kolku cini?",
      igCreatedAt: new Date(Date.UTC(2026, 11, 1, 0, ++minute)),
      status,
      analysis:
        status === "new"
          ? undefined
          : {
              create: {
                businessId: owner.id,
                intent: "price",
                productId: owner.productId,
                confidence: 0.92,
                needsHuman: status === "waiting_human",
                suggestedReply: "Здраво! Букет 15 рози е 1.080 ден.",
              },
            },
    },
  });
  return id;
}

const statusOf = async (id: string) =>
  (await db.comment.findUniqueOrThrow({ where: { id } })).status;
const reply = { kind: "public_reply", text: "Здраво!" } as const;
const answer = (id: string, input: Parameters<typeof answerComment>[4] = reply) =>
  answerComment(business.id, db, business.userId, id, input);

beforeAll(async () => {
  [business, other] = await Promise.all([newBusiness(), newBusiness()]);
});

afterAll(async () => {
  await db.business.deleteMany({ where: { id: { in: businessIds } } });
  await db.$disconnect();
});

describe("inbox list", () => {
  it("shows the newest first, with the analysis and the last reply", async () => {
    const own = await newBusiness();
    const old = await newComment("analyzed", own);
    const recent = await newComment("new", own);
    await answerComment(own.id, db, own.userId, old, reply);

    const { comments, hasMore } = await listInboxComments(own.id, db, "waiting", 1);
    expect(hasMore).toBe(false);
    expect(comments.map((c) => c.id)).toEqual([recent, old]);
    expect(comments[0]).toMatchObject({ status: "new", analysis: null, reply: null });
    expect(comments[1]).toMatchObject({
      username: "kupuvac",
      post: { caption: "Нова објава" },
      analysis: { intent: "price", productName: "Букет 15 рози", confidence: 0.92 },
      reply: { status: "pending", mode: "manual", text: "Здраво!", sentByName: "Ана" },
    });
  });

  it("splits comments into tabs and pages, and counts them", async () => {
    const own = await newBusiness();
    for (let i = 0; i < INBOX_PAGE_SIZE + 1; i++) await newComment("analyzed", own);
    for (const status of ["new", "waiting_human", "replied", "hidden", "ignored"] as const) {
      await newComment(status, own);
    }
    const waiting = INBOX_PAGE_SIZE + 3;
    expect(await countInboxComments(own.id, db)).toEqual({
      waiting,
      replied: 1,
      hidden: 1,
      ignored: 1,
    });
    // At level 1 suggestions wait for approval too, so the home page counts them.
    expect((await getDashboardSummary(own.id, db)).waitingComments).toBe(waiting);

    const first = await listInboxComments(own.id, db, "waiting", 1);
    const second = await listInboxComments(own.id, db, "waiting", 2);
    expect([first.comments.length, first.hasMore]).toEqual([INBOX_PAGE_SIZE, true]);
    expect([second.comments.length, second.hasMore]).toEqual([3, false]);
    const ids = [...first.comments, ...second.comments].map((c) => c.id);
    expect(new Set(ids).size).toBe(waiting);
  });
});

describe("answering a comment", () => {
  it("stores a reply or a hide, and leaves the comment waiting until it is sent", async () => {
    const replied = await newComment("waiting_human");
    const hidden = await newComment();
    expect(await answer(replied)).toEqual({ replyId: expect.any(String) });
    expect(await answer(hidden, { kind: "hide" })).toEqual({ replyId: expect.any(String) });

    const rows = await db.reply.findMany({ where: { commentId: { in: [replied, hidden] } } });
    expect(rows.find((r) => r.commentId === replied)).toMatchObject({
      kind: "public_reply",
      mode: "manual",
      status: "pending",
      text: "Здраво!",
      sentByUserId: business.userId,
    });
    expect(rows.find((r) => r.commentId === hidden)).toMatchObject({ kind: "hide", text: null });
    expect(await statusOf(replied)).toBe("waiting_human");
    expect(await statusOf(hidden)).toBe("analyzed");
  });

  it("lets only one of several users answer at the same time", async () => {
    const id = await newComment();
    const results = await Promise.all([
      answer(id),
      answer(id),
      answer(id, { kind: "hide" }),
      ignoreComment(business.id, db, id),
    ]);
    const queued = results.filter((r) => typeof r === "object" && "replyId" in r);
    expect(await db.reply.count({ where: { commentId: id } })).toBe(queued.length);
    expect(queued).toHaveLength(1);
  });

  it("allows another try only after the first one failed", async () => {
    const id = await newComment();
    const first = await answer(id);
    expect(await answer(id)).toEqual({ problem: "handled" });
    expect(await ignoreComment(business.id, db, id)).toBe("handled");

    if (!("replyId" in first)) throw new Error("not queued");
    await markReplyFailed(other.id, db, first.replyId, "from another business");
    expect(await answer(id)).toEqual({ problem: "handled" });
    await markReplyFailed(business.id, db, first.replyId, "no queue");
    expect(await answer(id)).toEqual({ replyId: expect.any(String) });
  });

  it("refuses comments that are done or not analyzed yet", async () => {
    for (const status of ["replied", "hidden"] as const) {
      const id = await newComment(status);
      expect(await answer(id)).toEqual({ problem: "handled" });
      expect(await ignoreComment(business.id, db, id)).toBe("handled");
    }
    const fresh = await newComment("new");
    expect(await answer(fresh)).toEqual({ problem: "not_analyzed" });
    expect(await ignoreComment(business.id, db, fresh)).toBe("not_analyzed");
  });

  it("ignores a comment, which can still be answered later", async () => {
    const id = await newComment("waiting_human");
    expect(await ignoreComment(business.id, db, id)).toBe("ignored");
    expect(await statusOf(id)).toBe("ignored");
    expect(await answer(id)).toEqual({ replyId: expect.any(String) });
    expect(await statusOf(id)).toBe("waiting_human");
  });

  it("does not touch comments of another business", async () => {
    const id = await newComment("analyzed", other);
    expect(await answer(id)).toEqual({ problem: "not_found" });
    expect(await ignoreComment(business.id, db, id)).toBe("not_found");
    expect(await statusOf(id)).toBe("analyzed");
    expect(await db.reply.count({ where: { commentId: id } })).toBe(0);
    const { comments } = await listInboxComments(business.id, db, "waiting", 1);
    expect(comments.map((c) => c.id)).not.toContain(id);
  });
});
