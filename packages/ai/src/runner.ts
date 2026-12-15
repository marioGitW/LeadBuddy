import type { AiCallStatus, AiTask, PrismaClient } from "@leadbuddy/db";
import type { z } from "zod";
import { type ChatMessage, classifyError, type Provider } from "./provider.ts";
import { startOfSkopjeDay } from "./skopje-day.ts";
import type { AiResult } from "./types.ts";

export type RunTaskInput<S extends z.ZodType> = {
  db: PrismaClient;
  providers: Provider[];
  task: AiTask;
  promptVersion: string;
  messages: ChatMessage[];
  schema: S;
  /** Null for evaluation runs, which do not count against any business limit. */
  businessId: string | null;
  dailyLimit: number;
  commentId?: string;
  dmMessageId?: string;
  now?: () => Date;
};

type Outcome<T> =
  { ok: true; value: T } | { ok: false; status: AiCallStatus; switchProvider: boolean };

/**
 * Calls the providers in order with the rules in TECH.md section 5.1:
 * - network error, 5xx, 429 or timeout: switch to the next provider
 * - invalid JSON or schema: one retry on the same provider, then the next provider once
 * - nothing valid: `ai_failed`, the comment goes to a human
 * Every call writes one `ai_calls` row (section 5.5). Prompt and response text are not stored.
 */
export async function runTask<S extends z.ZodType>(
  input: RunTaskInput<S>,
): Promise<AiResult<z.infer<S>>> {
  const now = input.now ?? (() => new Date());
  const links = { commentId: input.commentId ?? null, dmMessageId: input.dmMessageId ?? null };

  const log = (data: {
    provider: Provider | null;
    status: AiCallStatus;
    fallbackUsed: boolean;
    latencyMs?: number;
    inputTokens?: number | null;
    outputTokens?: number | null;
  }) =>
    input.db.aiCall.create({
      data: {
        businessId: input.businessId,
        task: input.task,
        provider: data.provider?.name ?? null,
        model: data.provider?.model ?? null,
        promptVersion: input.promptVersion,
        status: data.status,
        fallbackUsed: data.fallbackUsed,
        latencyMs: data.latencyMs ?? null,
        inputTokens: data.inputTokens ?? null,
        outputTokens: data.outputTokens ?? null,
        ...links,
      },
      select: { id: true },
    });

  if (input.providers.length === 0) {
    return { ok: false, reason: "ai_not_configured", aiCallId: null };
  }

  if (input.businessId) {
    const used = await input.db.aiCall.count({
      where: {
        businessId: input.businessId,
        createdAt: { gte: startOfSkopjeDay(now()) },
        status: { not: "skipped_limit" },
      },
    });
    if (used >= input.dailyLimit) {
      const row = await log({ provider: null, status: "skipped_limit", fallbackUsed: false });
      return { ok: false, reason: "ai_limit", aiCallId: row.id };
    }
  }

  let lastCallId: string | null = null;

  for (const [index, provider] of input.providers.entries()) {
    const fallbackUsed = index > 0;
    // The first provider gets one retry for a bad answer, a fallback provider gets one try.
    const attempts = fallbackUsed ? 1 : 2;

    for (let attempt = 0; attempt < attempts; attempt++) {
      const started = Date.now();
      let outcome: Outcome<z.infer<S>>;
      let usage: { inputTokens: number | null; outputTokens: number | null } = {
        inputTokens: null,
        outputTokens: null,
      };
      try {
        const completion = await provider.complete(input.messages);
        usage = completion;
        outcome = parse(completion.content, input.schema);
      } catch (error) {
        outcome = { ok: false, ...classifyError(error) };
      }
      const row = await log({
        provider,
        status: outcome.ok ? "ok" : outcome.status,
        fallbackUsed,
        latencyMs: Date.now() - started,
        ...usage,
      });
      lastCallId = row.id;

      if (outcome.ok) {
        return {
          ok: true,
          value: outcome.value,
          promptVersion: input.promptVersion,
          aiCallId: row.id,
        };
      }
      if (outcome.status === "invalid_json" || outcome.status === "schema_error") {
        continue;
      }
      if (!outcome.switchProvider) {
        return { ok: false, reason: "ai_failed", aiCallId: row.id };
      }
      break;
    }
  }

  return { ok: false, reason: "ai_failed", aiCallId: lastCallId };
}

function parse<S extends z.ZodType>(content: string, schema: S): Outcome<z.infer<S>> {
  let json: unknown;
  try {
    json = JSON.parse(stripFence(content));
  } catch {
    return { ok: false, status: "invalid_json", switchProvider: true };
  }
  const result = schema.safeParse(json);
  return result.success
    ? { ok: true, value: result.data }
    : { ok: false, status: "schema_error", switchProvider: true };
}

/** Some models wrap JSON in a markdown code fence even in JSON mode. */
function stripFence(content: string): string {
  const match = content.trim().match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return match ? match[1]! : content;
}
