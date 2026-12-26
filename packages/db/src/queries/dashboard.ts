import type { PrismaClient } from "../generated/prisma/client.ts";
import { INBOX_TABS } from "./comments.ts";

/** Numbers for the dashboard home page, scoped to one business. */
export async function getDashboardSummary(businessId: string, db: PrismaClient) {
  const [business, activeProducts, waitingComments, newOrders] = await Promise.all([
    db.business.findUniqueOrThrow({
      where: { id: businessId },
      select: { name: true, slug: true, automationLevel: true },
    }),
    db.product.count({ where: { businessId, archivedAt: null } }),
    db.comment.count({ where: { businessId, status: { in: INBOX_TABS.waiting } } }),
    db.order.count({ where: { businessId, status: "new" } }),
  ]);
  return { business, activeProducts, waitingComments, newOrders };
}
