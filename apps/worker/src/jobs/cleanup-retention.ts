import type { JobContext } from "./context.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Deletes data past its retention period (DB.md section 9). */
export async function cleanupRetention(ctx: JobContext): Promise<void> {
  const now = ctx.now();
  const yearAgo = new Date(now);
  yearAgo.setUTCFullYear(yearAgo.getUTCFullYear() - 1);
  const ninetyDaysAgo = new Date(now.getTime() - 90 * DAY_MS);

  const totals = { orders: 0, dmMessages: 0, leads: 0, comments: 0, aiCalls: 0 };
  const businesses = await ctx.db.business.findMany({ select: { id: true } });

  for (const { id: businessId } of businesses) {
    const old = { businessId, createdAt: { lt: yearAgo } };
    // Analyses, replies and order items go with their parents by cascade.
    // Evaluation ai_calls have no business and are kept until the end of the project.
    const [orders, dmMessages, leads, comments, aiCalls] = await ctx.db.$transaction([
      ctx.db.order.deleteMany({ where: old }),
      ctx.db.dmMessage.deleteMany({ where: old }),
      ctx.db.lead.deleteMany({ where: old }),
      ctx.db.comment.deleteMany({ where: old }),
      ctx.db.aiCall.deleteMany({ where: { businessId, createdAt: { lt: ninetyDaysAgo } } }),
    ]);
    totals.orders += orders.count;
    totals.dmMessages += dmMessages.count;
    totals.leads += leads.count;
    totals.comments += comments.count;
    totals.aiCalls += aiCalls.count;
  }

  ctx.log.info(totals, "retention cleanup done");
}
