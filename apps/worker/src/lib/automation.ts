import type { Intent } from "@leadbuddy/db";

export type AutomationDecision = "wait" | "auto_reply" | "auto_hide";

/**
 * What happens to an analyzed comment without a human (PRD.md AC-C6 to AC-C9, D7).
 * Level 1: nothing. Level 2: praise is replied to and spam is hidden. Level 3: any intent.
 * Complaints and anything that needs a human always wait, at every level.
 */
export function decideAutomation(input: {
  level: number;
  intent: Intent;
  confidence: number;
  needsHuman: boolean;
  hasReply: boolean;
  threshold: number;
}): AutomationDecision {
  const threshold = Math.max(input.threshold, 0.85);
  if (input.needsHuman || input.intent === "complaint" || input.confidence < threshold) {
    return "wait";
  }
  if (input.level === 2) {
    if (input.intent === "spam") return "auto_hide";
    if (input.intent === "praise" && input.hasReply) return "auto_reply";
    return "wait";
  }
  if (input.level === 3) {
    if (input.intent === "spam") return "auto_hide";
    return input.hasReply ? "auto_reply" : "wait";
  }
  return "wait";
}

/** Intents that make the author a lead (PRD.md AC-O1). */
export const BUYING_INTENTS: readonly Intent[] = ["price", "availability", "delivery", "order"];
