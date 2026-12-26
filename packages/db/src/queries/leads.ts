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
