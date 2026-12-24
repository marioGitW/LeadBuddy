import { randomUUID } from "node:crypto";
import { createPrismaClient } from "@leadbuddy/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// The real route handler against the local Postgres. The session cookie and the job queue
// are faked, because the queue exists only after the worker has run.
const session = vi.hoisted(() => ({
  current: null as { user: { id: string; businessId: string; role: string } } | null,
}));
const queueReply = vi.hoisted(() => vi.fn(async (_payload: object) => undefined));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: async () => session.current }));
vi.mock("@/lib/queue", () => ({ queueReply, logQueueError: () => undefined }));

const { POST } = await import("./[id]/route");

const db = createPrismaClient();
const businessId = randomUUID();
const otherId = randomUUID();
const postId = randomUUID();
let employeeId = "";

beforeAll(async () => {
  await db.business.create({
    data: {
      id: businessId,
      name: "Тест бизнис",
      slug: `test-${businessId}`,
      posts: { create: { id: postId, caption: "Тест", status: "published" } },
    },
  });
  await db.business.create({ data: { id: otherId, name: "Друг", slug: `test-${otherId}` } });
  const user = (business: string) =>
    db.user.create({
      data: {
        businessId: business,
        email: `test-${business}@demo.local`,
        name: "Ана",
        role: "employee",
        passwordHash: "x",
      },
    });
  employeeId = (await user(businessId)).id;
  otherUserId = (await user(otherId)).id;
});
let otherUserId = "";

beforeEach(() => {
  session.current = { user: { id: employeeId, businessId, role: "employee" } };
  queueReply.mockReset();
});

afterAll(async () => {
  await db.business.deleteMany({ where: { id: { in: [businessId, otherId] } } });
  await db.$disconnect();
});

async function newComment() {
  const id = randomUUID();
  await db.comment.create({
    data: {
      id,
      businessId,
      postId,
      igCommentId: `test_${id}`,
      igUserId: "test_user",
      text: "kolku cini?",
      igCreatedAt: new Date(),
      status: "analyzed",
      analysis: { create: { businessId, intent: "price", needsHuman: false } },
    },
  });
  return id;
}

const act = (id: string, body: unknown) =>
  POST(
    new Request("http://localhost/api/comments", { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ id }) },
  );
const repliesOf = (commentId: string) => db.reply.findMany({ where: { commentId } });

describe("comments API", () => {
  it("lets an employee send a reply, in any script, through the queue", async () => {
    const id = await newComment();
    expect((await act(id, { action: "reply", text: "  Имаме XL.  " })).status).toBe(202);
    const [reply] = await repliesOf(id);
    expect(reply).toMatchObject({ text: "Имаме XL.", sentByUserId: employeeId, status: "pending" });
    expect(queueReply.mock.calls).toEqual([[{ businessId, replyId: reply!.id }]]);
    expect((await act(id, { action: "reply", text: "Уште еден" })).status).toBe(409);
    expect(queueReply).toHaveBeenCalledTimes(1);
  });

  it("hides through the queue, and ignores without it", async () => {
    const hidden = await newComment();
    expect((await act(hidden, { action: "hide" })).status).toBe(202);
    expect((await repliesOf(hidden)).map((r) => [r.kind, r.text])).toEqual([["hide", null]]);
    expect(queueReply).toHaveBeenCalledTimes(1);

    const ignored = await newComment();
    expect((await act(ignored, { action: "ignore" })).status).toBe(204);
    expect(await repliesOf(ignored)).toEqual([]);
    expect(queueReply).toHaveBeenCalledTimes(1);
  });

  it("marks the reply as failed when the queue does not work, so it can be sent again", async () => {
    const id = await newComment();
    queueReply.mockRejectedValueOnce(new Error("Queue send-reply does not exist"));
    expect((await act(id, { action: "reply", text: "Здраво!" })).status).toBe(503);
    expect((await repliesOf(id)).map((r) => r.status)).toEqual(["failed"]);
    expect((await act(id, { action: "reply", text: "Здраво!" })).status).toBe(202);
  });

  it("refuses wrong input", async () => {
    const id = await newComment();
    for (const body of [
      null,
      {},
      { action: "delete" },
      { action: "reply" },
      { action: "reply", text: "  " },
      { action: "reply", text: "а".repeat(1001) },
    ]) {
      expect([body, (await act(id, body)).status]).toEqual([body, 400]);
    }
    expect(await repliesOf(id)).toEqual([]);
  });

  it("answers 401 without login and 404 for a comment of another business", async () => {
    const id = await newComment();
    session.current = { user: { id: otherUserId, businessId: otherId, role: "owner" } };
    for (const body of [{ action: "reply", text: "Х" }, { action: "hide" }, { action: "ignore" }]) {
      expect((await act(id, body)).status).toBe(404);
      expect((await act("not-an-id", body)).status).toBe(404);
    }
    session.current = null;
    expect((await act(id, { action: "hide" })).status).toBe(401);
    expect(await repliesOf(id)).toEqual([]);
    expect(queueReply).not.toHaveBeenCalled();
  });
});
