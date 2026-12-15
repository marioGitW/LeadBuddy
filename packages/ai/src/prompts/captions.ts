import type { ChatMessage } from "../provider.ts";

export const CAPTIONS_PROMPT_VERSION = "captions@1";

const SYSTEM = `You write Instagram captions for a small business in North Macedonia.

Return one JSON object: {"captions": ["...", "...", "..."]} with exactly three different captions.

Rules:
- Macedonian only, Cyrillic letters only. No Serbian, Bulgarian or Russian words or letters.
- Use the tone from the context.
- Use only facts from the context. Every price, promotion and delivery detail must be in it.
  Write prices like "1.080 ден.". When there is a promotion, use "price_with_promotion".
- Each caption is one to four short sentences and may end with a few hashtags in Cyrillic.
- Mention that orders go through the link in the profile.`;

export function buildCaptionMessages(context: object): ChatMessage[] {
  return [
    { role: "system", content: SYSTEM },
    { role: "user", content: `Context:\n${JSON.stringify(context, null, 2)}` },
  ];
}
