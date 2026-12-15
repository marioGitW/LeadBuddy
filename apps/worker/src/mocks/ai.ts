import type { AiClient } from "../ports/ai.ts";

/**
 * Stands in for `packages/ai` until it is built. It never guesses: every comment and
 * message waits for a human with reason `ai_not_configured` (D6).
 */
export class MockAiClient implements AiClient {
  async analyzeComment() {
    return { ok: false as const, reason: "ai_not_configured" as const, aiCallId: null };
  }

  async extractOrder() {
    return { ok: false as const, reason: "ai_not_configured" as const, aiCallId: null };
  }
}
