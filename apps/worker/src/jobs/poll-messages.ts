import { Prisma } from "@leadbuddy/db";
import type { JobContext } from "./context.ts";
import { getActiveAccount, markNeedsReconnectIfTokenInvalid } from "./instagram-account.ts";
import { JOB } from "./names.ts";

/** Fetches messages from testers and queues them for order extraction. */
export async function pollMessages(ctx: JobContext): Promise<void> {
  const businesses = await ctx.db.business.findMany({
    where: {
      privateRepliesEnabled: true,
      NOT: { testAccounts: { isEmpty: true } },
      instagramAccount: { is: { status: "active" } },
    },
    select: { id: true },
  });

  for (const { id: businessId } of businesses) {
    const log = ctx.log.child({ businessId });
    const account = await getActiveAccount(ctx, businessId);
    if (!account) continue;
    try {
      const messages = await ctx.ig.listMessages(account.token, account.igUserId);
      let queued = 0;
      for (const m of messages) {
        if (m.fromId === account.igUserId) continue;
        const lead = await ctx.db.lead.findFirst({
          where: { businessId, igScopedUserId: m.fromId },
          select: { id: true },
        });
        // Messages only come from testers who already commented, so they have a lead.
        if (!lead) continue;
        try {
          const stored = await ctx.db.dmMessage.create({
            data: {
              businessId,
              leadId: lead.id,
              igMessageId: m.id,
              direction: "inbound",
              text: m.text,
              status: "sent",
              sentAt: m.timestamp,
            },
            select: { id: true },
          });
          await ctx.enqueue(
            JOB.extractOrder,
            { businessId, dmMessageId: stored.id },
            { singletonKey: stored.id },
          );
          queued++;
        } catch (error) {
          // Already stored on an earlier poll (unique ig_message_id).
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            continue;
          }
          throw error;
        }
      }
      log.info({ queued }, "messages polled");
    } catch (error) {
      if (!(await markNeedsReconnectIfTokenInvalid(ctx, account, error))) {
        log.error({ err: error }, "message poll failed");
      }
    }
  }
}
