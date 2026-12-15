// Fallback rules and ai_calls logging, against Postgres with fake providers.

import { randomUUID } from "node:crypto";
import { createPrismaClient } from "@leadbuddy/db";
import OpenAI from "openai";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import type { Completion, Provider } from "./provider.ts";
import { runTask } from "./runner.ts";

const db = createPrismaClient();
const businessId = randomUUID();
const schema = z.object({ answer: z.string() });

beforeAll(async () => {
  await db.business.create({
    data: { id: businessId, name: "Тест AI", slug: `test-ai-${businessId}` },
  });
});
afterAll(async () => {
  await db.business.delete({ where: { id: businessId } });
  await db.$disconnect();
});

function fake(name: "gemini" | "groq", answers: (string | Error)[]): Provider & { calls: number } {
  const provider = {
    name,
    model: `${name}-test`,
    calls: 0,
    async complete(): Promise<Completion> {
      const answer = answers[provider.calls++] ?? answers[answers.length - 1]!;
      if (answer instanceof Error) throw answer;
      return { content: answer, inputTokens: 10, outputTokens: 5 };
    },
  };
  return provider;
}

const run = (
  providers: Provider[],
  options: { dailyLimit?: number; business?: string | null } = {},
) =>
  runTask({
    db,
    providers,
    task: "comment_analysis",
    promptVersion: "test@1",
    messages: [{ role: "user", content: "x" }],
    schema,
    businessId: options.business === undefined ? businessId : options.business,
    dailyLimit: options.dailyLimit ?? 500,
  });

const rows = (id: string | null) => db.aiCall.findUniqueOrThrow({ where: { id: id! } });

describe("runTask", () => {
  it("returns the parsed answer and logs one call", async () => {
    const gemini = fake("gemini", ['{"answer":"да"}']);
    const result = await run([gemini]);
    expect(result).toMatchObject({ ok: true, value: { answer: "да" }, promptVersion: "test@1" });
    const row = await rows(result.aiCallId);
    expect(row).toMatchObject({
      provider: "gemini",
      model: "gemini-test",
      status: "ok",
      fallbackUsed: false,
      inputTokens: 10,
    });
  });

  it("retries invalid JSON once on the same provider", async () => {
    const gemini = fake("gemini", ["not json", '{"answer":"да"}']);
    const groq = fake("groq", ['{"answer":"groq"}']);
    const result = await run([gemini, groq]);
    expect(result.ok && result.value.answer).toBe("да");
    expect(gemini.calls).toBe(2);
    expect(groq.calls).toBe(0);
  });

  it("tries Groq once after two bad answers from Gemini", async () => {
    const gemini = fake("gemini", ['{"wrong":1}']);
    const groq = fake("groq", ['{"answer":"groq"}']);
    const result = await run([gemini, groq]);
    expect(result.ok && result.value.answer).toBe("groq");
    expect(gemini.calls).toBe(2);
    expect((await rows(result.aiCallId)).fallbackUsed).toBe(true);
  });

  it("switches to Groq on a rate limit, a timeout or a network error", async () => {
    for (const error of [
      new OpenAI.RateLimitError(429, undefined, "rate limited", new Headers()),
      new OpenAI.APIConnectionTimeoutError(),
      new OpenAI.APIConnectionError({ message: "offline" }),
      new OpenAI.InternalServerError(503, undefined, "down", new Headers()),
    ]) {
      const gemini = fake("gemini", [error]);
      const groq = fake("groq", ['{"answer":"groq"}']);
      const result = await run([gemini, groq]);
      expect(result.ok).toBe(true);
      expect(gemini.calls).toBe(1);
    }
  });

  it("logs the failed Gemini call with its status", async () => {
    const before = new Date();
    await run([
      fake("gemini", [new OpenAI.APIConnectionTimeoutError()]),
      fake("groq", ['{"answer":"x"}']),
    ]);
    const timeouts = await db.aiCall.count({
      where: { businessId, status: "timeout", createdAt: { gte: before } },
    });
    expect(timeouts).toBe(1);
  });

  it("returns ai_failed when every provider fails", async () => {
    const result = await run([fake("gemini", ["nope"]), fake("groq", ["nope"])]);
    expect(result).toMatchObject({ ok: false, reason: "ai_failed" });
  });

  it("does not switch provider on other 4xx errors", async () => {
    const groq = fake("groq", ['{"answer":"x"}']);
    const result = await run([
      fake("gemini", [new OpenAI.BadRequestError(400, undefined, "bad", new Headers())]),
      groq,
    ]);
    expect(result).toMatchObject({ ok: false, reason: "ai_failed" });
    expect(groq.calls).toBe(0);
  });

  it("returns ai_not_configured without providers", async () => {
    expect(await run([])).toEqual({ ok: false, reason: "ai_not_configured", aiCallId: null });
  });

  it("stops at the daily limit and logs skipped_limit", async () => {
    const gemini = fake("gemini", ['{"answer":"да"}']);
    const result = await run([gemini], { dailyLimit: 1 });
    expect(result).toMatchObject({ ok: false, reason: "ai_limit" });
    expect(gemini.calls).toBe(0);
    expect((await rows(result.aiCallId)).status).toBe("skipped_limit");
  });

  it("does not count evaluation runs against a limit", async () => {
    const result = await run([fake("gemini", ['{"answer":"eval"}'])], {
      dailyLimit: 0,
      business: null,
    });
    expect(result.ok).toBe(true);
    await db.aiCall.delete({ where: { id: result.aiCallId! } });
  });
});
