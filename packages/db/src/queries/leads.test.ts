import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "../client.ts";
import type { Prisma } from "../generated/prisma/client.ts";
import type { OrderStatus } from "../generated/prisma/enums.ts";
import { countLeads, LEADS_PAGE_SIZE, listLeads, mergeLeads, setLeadStatus } from "./leads.ts";

const db = createPrismaClient();
const businessIds: string[] = [];

async function newBusiness() {
  const id = randomUUID();
  businessIds.push(id);
  await db.business.create({ data: { id, name: "Тест бизнис", slug: `test-${id}` } });
  return id;
}

let businessId = "";
let otherId = "";

beforeAll(async () => {
  [businessId, otherId] = await Promise.all([newBusiness(), newBusiness()]);
});

afterAll(async () => {
  await db.business.deleteMany({ where: { id: { in: businessIds } } });
  await db.$disconnect();
});

const newLead = (data: Partial<Prisma.LeadUncheckedCreateInput> = {}) =>
  db.lead.create({ data: { businessId, ...data } });

/** A lead that wrote a comment on its own post, as the worker stores it. */
async function newInstagramLead(username: string, data: Partial<Prisma.LeadUncheckedCreateInput>) {
  const post = await db.post.create({
    data: { businessId, caption: `Објава за ${username}`, status: "published" },
  });
  const comment = await db.comment.create({
    data: {
      businessId,
      postId: post.id,
      igCommentId: `test_${randomUUID()}`,
      igUserId: `ig_${username}`,
      username,
      text: "kolku cini?",
      igCreatedAt: new Date(),
    },
  });
  return newLead({
    username,
    igScopedUserId: `ig_${username}`,
    firstCommentId: comment.id,
    firstPostId: post.id,
    ...data,
  });
}

const newOrder = (leadId: string, status: OrderStatus = "new") =>
  db.order.create({
    data: {
      businessId,
      leadId,
      source: "order_page",
      status,
      city: "Скопје",
      subtotal: 100,
      deliveryPrice: 50,
      total: 150,
    },
  });

const leadById = (id: string) => db.lead.findUnique({ where: { id } });

describe("lead list", () => {
  it("shows the first comment, its post and the orders that are not cancelled", async () => {
    const lead = await newInstagramLead("lista", { status: "ordered" });
    await newOrder(lead.id);
    await newOrder(lead.id, "cancelled");

    const { leads, hasMore } = await listLeads(businessId, db, "ordered", 1);
    expect(hasMore).toBe(false);
    expect(leads).toHaveLength(1);
    expect(leads[0]).toMatchObject({
      id: lead.id,
      username: "lista",
      firstCommentText: "kolku cini?",
      firstPost: { caption: "Објава за lista", permalink: null },
      orderCount: 1,
    });
    expect((await listLeads(otherId, db, "ordered", 1)).leads).toEqual([]);
  });

  it("splits leads into pages and counts every status", async () => {
    const own = await newBusiness();
    await db.lead.createMany({
      data: Array.from({ length: LEADS_PAGE_SIZE + 1 }, () => ({ businessId: own })),
    });
    await newLead({ businessId: own, status: "lost" });

    expect(await countLeads(own, db)).toEqual({
      new: LEADS_PAGE_SIZE + 1,
      contacted: 0,
      ordered: 0,
      lost: 1,
    });
    const first = await listLeads(own, db, "new", 1);
    const second = await listLeads(own, db, "new", 2);
    expect([first.leads.length, first.hasMore]).toEqual([LEADS_PAGE_SIZE, true]);
    expect([second.leads.length, second.hasMore]).toEqual([1, false]);
  });
});

describe("lead status", () => {
  it("changes by hand, but not while the lead has an order", async () => {
    const lead = await newLead();
    expect(await setLeadStatus(businessId, db, lead.id, "contacted")).toBe("saved");
    expect((await leadById(lead.id))?.status).toBe("contacted");

    const order = await newOrder(lead.id);
    expect(await setLeadStatus(businessId, db, lead.id, "lost")).toBe("has_order");
    await db.order.update({ where: { id: order.id }, data: { status: "cancelled" } });
    expect(await setLeadStatus(businessId, db, lead.id, "lost")).toBe("saved");
  });

  it("does not touch a lead of another business", async () => {
    const lead = await newLead();
    expect(await setLeadStatus(otherId, db, lead.id, "lost")).toBe("not_found");
    expect((await leadById(lead.id))?.status).toBe("new");
  });
});

describe("merging leads", () => {
  it("keeps the lead from Instagram, whichever one the user opened", async () => {
    for (const openInstagramLead of [true, false]) {
      const suffix = openInstagramLead ? "a" : "b";
      const fromComment = await newInstagramLead(`ana_${suffix}`, { status: "contacted" });
      const fromOrder = await newLead({ username: `anna_${suffix}`, status: "ordered" });
      const order = await newOrder(fromOrder.id);
      const message = await db.dmMessage.create({
        data: { businessId, leadId: fromOrder.id, direction: "inbound", text: "Здраво" },
      });

      const [opened, typed] = openInstagramLead
        ? [fromComment, fromOrder]
        : [fromOrder, fromComment];
      expect(await mergeLeads(businessId, db, opened.id, typed.username!)).toBe("merged");

      expect(await leadById(fromOrder.id)).toBeNull();
      expect(await leadById(fromComment.id)).toMatchObject({
        username: `ana_${suffix}`,
        igScopedUserId: `ig_ana_${suffix}`,
        status: "ordered",
        firstCommentId: fromComment.firstCommentId,
      });
      // The order now also knows which post it came from.
      expect(await db.order.findUnique({ where: { id: order.id } })).toMatchObject({
        leadId: fromComment.id,
        postId: fromComment.firstPostId,
      });
      expect(await db.dmMessage.findUnique({ where: { id: message.id } })).toMatchObject({
        leadId: fromComment.id,
      });
    }
  });

  it("does not forget that a private reply was sent", async () => {
    const sentAt = new Date("2026-12-01T10:00:00Z");
    const lead = await newLead({ username: "tester_1" });
    await newLead({ username: "tester_2", privateReplySentAt: sentAt });
    expect(await mergeLeads(businessId, db, lead.id, "tester_2")).toBe("merged");
    expect((await leadById(lead.id))?.privateReplySentAt).toEqual(sentAt);
  });

  it("refuses two Instagram users, itself, unknown names and other businesses", async () => {
    const first = await newInstagramLead("prv", {});
    await newInstagramLead("vtor", {});
    await newLead({ businessId: otherId, username: "tugj" });
    expect(await mergeLeads(businessId, db, first.id, "vtor")).toBe("both_from_instagram");
    expect(await mergeLeads(businessId, db, first.id, "prv")).toBe("unknown_username");
    expect(await mergeLeads(businessId, db, first.id, "tugj")).toBe("unknown_username");
    expect(await mergeLeads(otherId, db, first.id, "tugj")).toBe("not_found");
    expect(await db.lead.count({ where: { username: { in: ["prv", "vtor", "tugj"] } } })).toBe(3);
  });
});
