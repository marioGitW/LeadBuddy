// What the worker needs from the AI module. `packages/ai` will implement this with Gemini
// and Groq (TECH.md section 5). Until then the worker runs with the mock in src/mocks/ai.ts.

import type { Intent, Script } from "@leadbuddy/db";

/** The `CommentAnalysis` contract from TECH.md section 5.2, after validation. */
export type CommentAnalysis = {
  intent: Intent;
  script: Script;
  productId: string | null;
  variant: string | null;
  city: string | null;
  confidence: number;
  needsHuman: boolean;
  reason: string | null;
  reply: string | null;
};

export type AiFailureReason = "ai_failed" | "ai_limit" | "ai_not_configured";

export type AiResult<T> =
  | { ok: true; value: T; promptVersion: string; aiCallId: string | null }
  | { ok: false; reason: AiFailureReason; aiCallId: string | null };

export type OrderExtraction = {
  address: string | null;
  phone: string | null;
  day: string | null;
  missing: ("address" | "phone" | "day")[];
};

export interface AiClient {
  analyzeComment(input: {
    businessId: string;
    commentId: string;
    text: string;
  }): Promise<AiResult<CommentAnalysis>>;
  extractOrder(input: {
    businessId: string;
    dmMessageId: string;
    text: string;
  }): Promise<AiResult<OrderExtraction>>;
}
