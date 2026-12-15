import { decryptToken } from "../lib/token-crypto.ts";
import { InstagramApiError } from "../ports/instagram.ts";
import type { JobContext } from "./context.ts";

/** The connected, active account of a business with its decrypted token, or null. */
export async function getActiveAccount(ctx: JobContext, businessId: string) {
  const account = await ctx.db.instagramAccount.findFirst({
    where: { businessId, status: "active" },
    select: { id: true, igUserId: true, accessTokenEnc: true },
  });
  if (!account) return null;
  return {
    id: account.id,
    businessId,
    igUserId: account.igUserId,
    token: decryptToken(account.accessTokenEnc, ctx.config.tokenEncryptionKey),
  };
}

/** Error code 190 stops polling for the account until the owner reconnects (TECH.md 6.3). */
export async function markNeedsReconnectIfTokenInvalid(
  ctx: JobContext,
  account: { id: string; businessId: string },
  error: unknown,
): Promise<boolean> {
  if (error instanceof InstagramApiError && error.tokenInvalid) {
    await ctx.db.instagramAccount.update({
      where: { id: account.id, businessId: account.businessId },
      data: { status: "needs_reconnect" },
    });
    ctx.log.warn(
      { businessId: account.businessId },
      "instagram token invalid, account needs reconnect",
    );
    return true;
  }
  return false;
}

/** Retry 429 and 5xx through pg-boss, give up on other errors or on the last attempt. */
export function shouldRetry(error: unknown, isLast: boolean): boolean {
  if (isLast) return false;
  if (error instanceof InstagramApiError) return error.retryable;
  return true;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message.slice(0, 500) : "unknown error";
}
