import type { JobContext } from "./context.ts";
import type { JobPayloads } from "./names.ts";

/**
 * Reads address, phone and day from a tester's message.
 *
 * Creating the order (`source = dm`) needs the server-side price calculation from PRD.md
 * AC-O6, which comes with the orders feature. Until then this job only records the outcome
 * in the log, and the conversation waits for a human.
 */
export async function extractOrder(
  ctx: JobContext,
  { businessId, dmMessageId }: JobPayloads["extract-order"],
): Promise<void> {
  const log = ctx.log.child({ businessId, dmMessageId });
  const message = await ctx.db.dmMessage.findFirst({
    where: { id: dmMessageId, businessId, direction: "inbound" },
    select: { text: true, leadId: true },
  });
  if (!message) return;

  const result = await ctx.ai.extractOrder({ businessId, dmMessageId, text: message.text });
  if (!result.ok) {
    log.info({ reason: result.reason }, "order details wait for a human");
    return;
  }
  log.info({ missing: result.value.missing }, "order details extracted");
}
