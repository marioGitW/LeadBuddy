import type { Tone } from "../generated/prisma/enums.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";

export type BusinessSettings = {
  name: string;
  tone: Tone;
  /** 1 to 3 (PRD.md AC-C6 to AC-C8). */
  automationLevel: number;
  privateRepliesEnabled: boolean;
  /** Instagram usernames, lowercase and without "@", as the worker compares them. */
  testAccounts: string[];
};

export function getBusinessSettings(
  businessId: string,
  db: PrismaClient,
): Promise<BusinessSettings> {
  return db.business.findUniqueOrThrow({
    where: { id: businessId },
    select: {
      name: true,
      tone: true,
      automationLevel: true,
      privateRepliesEnabled: true,
      testAccounts: true,
    },
  });
}

/** The worker reads the settings for every comment, so a change applies from the next one. */
export async function updateBusinessSettings(
  businessId: string,
  db: PrismaClient,
  settings: BusinessSettings,
): Promise<void> {
  const { name, tone, automationLevel, privateRepliesEnabled, testAccounts } = settings;
  await db.business.update({
    where: { id: businessId },
    data: { name, tone, automationLevel, privateRepliesEnabled, testAccounts },
  });
}
