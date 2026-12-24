import type { KbRuleType } from "../generated/prisma/enums.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";

/** A question with its answer (`faq`), or a topic that always goes to a human (`never_auto`). */
export type KbRuleInput = { type: KbRuleType; topic: string; answer: string | null };
export type KbRuleDetails = KbRuleInput & { id: string };

export function listKbRules(businessId: string, db: PrismaClient): Promise<KbRuleDetails[]> {
  return db.kbRule.findMany({
    where: { businessId },
    select: { id: true, type: true, topic: true, answer: true },
    orderBy: { id: "asc" },
  });
}

/** Adds a rule, or changes the one with `ruleId`. Returns false when there is no such rule. */
export async function saveKbRule(
  businessId: string,
  db: PrismaClient,
  ruleId: string | null,
  { type, topic, answer }: KbRuleInput,
): Promise<boolean> {
  const data = { type, topic, answer };
  if (ruleId === null) {
    await db.kbRule.create({ data: { businessId, ...data } });
    return true;
  }
  const updated = await db.kbRule.updateMany({ where: { id: ruleId, businessId }, data });
  return updated.count > 0;
}

export async function deleteKbRule(
  businessId: string,
  db: PrismaClient,
  ruleId: string,
): Promise<boolean> {
  const deleted = await db.kbRule.deleteMany({ where: { id: ruleId, businessId } });
  return deleted.count > 0;
}
