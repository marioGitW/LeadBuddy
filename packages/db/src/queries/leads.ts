import type { Prisma, PrismaClient } from "../generated/prisma/client.ts";
import type { LeadStatus } from "../generated/prisma/enums.ts";

export const LEADS_PAGE_SIZE = 30;

/** The statuses a user may choose. "ordered" comes only from an order. */
export const MANUAL_LEAD_STATUSES = ["new", "contacted", "lost"] as const;
export type ManualLeadStatus = (typeof MANUAL_LEAD_STATUSES)[number];

const leadSelect = {
  id: true,
  username: true,
  status: true,
  createdAt: true,
  firstComment: { select: { text: true } },
  firstPost: { select: { caption: true, permalink: true } },
  // Cancelled orders do not count.
  _count: { select: { orders: { where: { status: { not: "cancelled" } } } } },
} satisfies Prisma.LeadSelect;

export type LeadDetails = Omit<
  Prisma.LeadGetPayload<{ select: typeof leadSelect }>,
  "_count" | "firstComment"
> & {
  /** Null when the lead came only from the order page. */
  firstCommentText: string | null;
  orderCount: number;
};

/** One page of the leads with this status, newest first. Pages start at 1. */
export async function listLeads(
  businessId: string,
  db: PrismaClient,
  status: LeadStatus,
  page: number,
): Promise<{ leads: LeadDetails[]; hasMore: boolean }> {
  const rows = await db.lead.findMany({
    where: { businessId, status },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * LEADS_PAGE_SIZE,
    take: LEADS_PAGE_SIZE + 1,
    select: leadSelect,
  });
  const leads = rows.slice(0, LEADS_PAGE_SIZE).map(({ _count, firstComment, ...lead }) => ({
    ...lead,
    firstCommentText: firstComment?.text ?? null,
    orderCount: _count.orders,
  }));
  return { leads, hasMore: rows.length > LEADS_PAGE_SIZE };
}

/** How many leads each status has. */
export async function countLeads(
  businessId: string,
  db: PrismaClient,
): Promise<Record<LeadStatus, number>> {
  const rows = await db.lead.groupBy({
    by: ["status"],
    where: { businessId },
    _count: { _all: true },
  });
  const counts: Record<LeadStatus, number> = { new: 0, contacted: 0, ordered: 0, lost: 0 };
  for (const row of rows) counts[row.status] = row._count._all;
  return counts;
}

/** Changes the status by hand. A lead with an order that is not cancelled stays "ordered". */
export async function setLeadStatus(
  businessId: string,
  db: PrismaClient,
  leadId: string,
  status: ManualLeadStatus,
): Promise<"saved" | "not_found" | "has_order"> {
  const updated = await db.lead.updateMany({
    where: { id: leadId, businessId, orders: { none: { status: { not: "cancelled" } } } },
    data: { status },
  });
  if (updated.count > 0) return "saved";
  const exists = await db.lead.count({ where: { id: leadId, businessId } });
  return exists > 0 ? "has_order" : "not_found";
}

// How far a lead has come. Merging keeps the furthest status.
const STATUS_ORDER: LeadStatus[] = ["lost", "new", "contacted", "ordered"];

export type MergeLeadsResult =
  | "merged"
  | "not_found"
  /** No other lead of this business has the username. */
  | "unknown_username"
  /** Both wrote comments, so they are two different Instagram users (PRD.md AC-O1). */
  | "both_from_instagram";

/**
 * Merges the lead with this username into the lead with `leadId`, or the other way around:
 * the lead that comes from Instagram stays, so the next comments still find it. Orders and
 * messages move to the lead that stays, and the other one is deleted.
 */
export function mergeLeads(
  businessId: string,
  db: PrismaClient,
  leadId: string,
  username: string,
): Promise<MergeLeadsResult> {
  return db.$transaction(async (tx): Promise<MergeLeadsResult> => {
    await lockLeads(businessId, tx);
    const lead = await tx.lead.findFirst({ where: { id: leadId, businessId } });
    if (!lead) return "not_found";
    const others = await tx.lead.findMany({
      where: { businessId, username, id: { not: leadId } },
      orderBy: { id: "asc" },
    });
    if (others.length === 0) return "unknown_username";
    const other = others.find((o) => !o.igScopedUserId || !lead.igScopedUserId);
    if (!other) return "both_from_instagram";

    const [kept, removed] = other.igScopedUserId ? [other, lead] : [lead, other];
    const firstPostId = kept.firstPostId ?? removed.firstPostId;
    const moved = { businessId, leadId: removed.id };
    await tx.order.updateMany({ where: moved, data: { leadId: kept.id } });
    await tx.dmMessage.updateMany({ where: moved, data: { leadId: kept.id } });
    // An order from the order page did not know its post until now (AC-O8).
    await tx.order.updateMany({
      where: { businessId, leadId: kept.id, postId: null },
      data: { postId: firstPostId },
    });
    await tx.lead.delete({ where: { id: removed.id, businessId } });
    await tx.lead.update({
      where: { id: kept.id, businessId },
      data: {
        username: kept.username ?? removed.username,
        firstCommentId: kept.firstCommentId ?? removed.firstCommentId,
        firstPostId,
        status:
          STATUS_ORDER.indexOf(removed.status) > STATUS_ORDER.indexOf(kept.status)
            ? removed.status
            : kept.status,
        // A tester gets one private reply, also after a merge (AC-O2).
        privateReplySentAt: kept.privateReplySentAt ?? removed.privateReplySentAt,
      },
    });
    return "merged";
  });
}

/**
 * One change of who is who at a time per business. Without it, a merge and a new order could
 * miss each other, or two orders could create the same lead twice.
 */
export async function lockLeads(businessId: string, tx: Prisma.TransactionClient): Promise<void> {
  await tx.$queryRaw`
    SELECT id FROM businesses WHERE id = ${businessId}::uuid FOR NO KEY UPDATE`;
}

/**
 * The lead of a buyer who wrote a comment. A buyer who first ordered on the order page has a
 * lead with only a username, which is used again, so nobody is saved twice (PRD.md AC-O1).
 */
export async function leadForComment(
  businessId: string,
  tx: Prisma.TransactionClient,
  comment: { id: string; postId: string; igUserId: string; username: string | null },
): Promise<{ id: string; privateReplySentAt: Date | null }> {
  await lockLeads(businessId, tx);
  const select = { id: true, privateReplySentAt: true } satisfies Prisma.LeadSelect;
  const { igUserId, username } = comment;
  const fromComment = { firstCommentId: comment.id, firstPostId: comment.postId };

  const known = await tx.lead.findFirst({
    where: { businessId, igScopedUserId: igUserId },
    select,
  });
  if (known) return known;

  const fromOrderPage = username
    ? await tx.lead.findFirst({
        where: { businessId, username, igScopedUserId: null },
        orderBy: { id: "asc" },
        select: { id: true },
      })
    : null;
  if (fromOrderPage) {
    return tx.lead.update({
      where: { id: fromOrderPage.id, businessId },
      data: { igScopedUserId: igUserId, ...fromComment },
      select,
    });
  }
  return tx.lead.create({
    data: { businessId, igScopedUserId: igUserId, username, ...fromComment },
    select,
  });
}
