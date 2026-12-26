import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "../client.ts";
import type { Prisma } from "../generated/prisma/client.ts";
import type { OrderStatus } from "../generated/prisma/enums.ts";
import { countLeads, LEADS_PAGE_SIZE, listLeads, setLeadStatus } from "./leads.ts";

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
