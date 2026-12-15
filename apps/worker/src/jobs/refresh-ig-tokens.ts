import { encryptToken } from "../lib/token-crypto.ts";
import type { JobContext } from "./context.ts";
import { getActiveAccount } from "./instagram-account.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Refreshes long-lived tokens older than 7 days (TECH.md section 6.3). */
export async function refreshIgTokens(ctx: JobContext): Promise<void> {
  const businesses = await ctx.db.business.findMany({
    where: {
      instagramAccount: {
        is: {
          status: "active",
          tokenRefreshedAt: { lt: new Date(ctx.now().getTime() - 7 * DAY_MS) },
        },
      },
    },
    select: { id: true },
  });

  for (const { id: businessId } of businesses) {
    const log = ctx.log.child({ businessId });
    const account = await getActiveAccount(ctx, businessId);
    if (!account) continue;
    try {
      const refreshed = await ctx.ig.refreshToken(account.token);
      const now = ctx.now();
      await ctx.db.instagramAccount.update({
        where: { id: account.id, businessId },
        data: {
          accessTokenEnc: encryptToken(refreshed.accessToken, ctx.config.tokenEncryptionKey),
          tokenRefreshedAt: now,
          tokenExpiresAt: new Date(now.getTime() + refreshed.expiresInSeconds * 1000),
        },
      });
      log.info("instagram token refreshed");
    } catch (error) {
      // Any failed refresh means the owner must reconnect (TECH.md section 6.3).
      await ctx.db.instagramAccount.update({
        where: { id: account.id, businessId },
        data: { status: "needs_reconnect" },
      });
      log.warn({ err: error instanceof Error ? error.message : "unknown" }, "token refresh failed");
    }
  }
}
