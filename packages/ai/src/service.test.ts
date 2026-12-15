// The comment analysis flow end to end on the seeded demo business, with a fake provider.

import { createPrismaClient, DEMO_BUSINESS_ID as BUSINESS_ID, seedId } from "@leadbuddy/db";
import { afterAll, describe, expect, it } from "vitest";
import { loadAiConfig } from "./config.ts";
import type { Provider } from "./provider.ts";
import { createAiService } from "./service.ts";

const db = createPrismaClient();
const callIds: string[] = [];
afterAll(async () => {
  await db.aiCall.deleteMany({ where: { id: { in: callIds } } });
  await db.$disconnect();
});

function providerAnswering(answer: object): Provider & { prompt: string } {
  const provider = {
    name: "gemini" as const,
    model: "gemini-test",
    prompt: "",
    async complete(messages: { content: string }[]) {
      provider.prompt = messages.map((m) => m.content).join("\n");
      return { content: JSON.stringify(answer), inputTokens: 1, outputTokens: 1 };
    },
  };
  return provider;
}

const answer = {
  intent: "price",
  script: "latin",
  product_id: seedId("product", 1),
  variant: "црвени",
  city: "Куманово",
  confidence: 0.92,
  needs_human: false,
  reason: null,
  reply: "Здраво! Букет 15 рози е 1.080 ден. Доставата до Куманово е 150 ден., истиот ден.",
};

describe("analyzeComment", () => {
  it("sends the matched knowledge base and accepts a grounded answer", async () => {
    const provider = providerAnswering(answer);
    const ai = createAiService({ db, config: loadAiConfig({}), providers: [provider] });
    const result = await ai.analyzeComment({
      businessId: BUSINESS_ID,
      commentId: seedId("comment", 1),
      text: "kolku cini buketot so crveni ruzi do kumanovo?",
    });
    if (result.aiCallId) callIds.push(result.aiCallId);

    expect(provider.prompt).toContain("Букет 15 рози");
    expect(provider.prompt).toContain("Куманово");
    expect(provider.prompt).not.toContain("Орхидеја");
    expect(result).toMatchObject({
      ok: true,
      promptVersion: "comment-analysis@1",
      value: { productId: seedId("product", 1), needsHuman: false, reply: answer.reply },
    });
  });

  it("sends an invented price to a human", async () => {
    const provider = providerAnswering({ ...answer, reply: "Букет 15 рози е 999 ден." });
    const ai = createAiService({ db, config: loadAiConfig({}), providers: [provider] });
    const result = await ai.analyzeComment({
      businessId: BUSINESS_ID,
      commentId: seedId("comment", 1),
      text: "kolku cini buketot?",
    });
    if (result.aiCallId) callIds.push(result.aiCallId);
    expect(result).toMatchObject({ ok: true, value: { needsHuman: true, reply: null } });
  });
});

describe("extractOrder", () => {
  it("recalculates the missing fields in code", async () => {
    const provider = providerAnswering({
      address: "ул. Демо 1",
      phone: "",
      day: "сабота",
      missing: [],
    });
    const ai = createAiService({ db, config: loadAiConfig({}), providers: [provider] });
    const message = await db.dmMessage.create({
      data: {
        businessId: BUSINESS_ID,
        leadId: seedId("lead", 1),
        direction: "inbound",
        text: "test",
      },
    });
    try {
      const result = await ai.extractOrder({
        businessId: BUSINESS_ID,
        dmMessageId: message.id,
        text: "ул. Демо 1, во сабота",
      });
      if (result.aiCallId) callIds.push(result.aiCallId);
      expect(result).toMatchObject({ ok: true, value: { missing: ["phone"] } });
    } finally {
      await db.aiCall.deleteMany({ where: { dmMessageId: message.id } });
      await db.dmMessage.delete({ where: { id: message.id } });
    }
  });
});
