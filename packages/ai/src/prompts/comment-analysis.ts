import type { ChatMessage } from "../provider.ts";
import type { PromptContext } from "../context.ts";

export const COMMENT_ANALYSIS_PROMPT_VERSION = "comment-analysis@1";

const SYSTEM = `You analyze Instagram comments for a small business in North Macedonia.
Comments are in Macedonian, written in Cyrillic or in Latin script ("kolku cini buketot do kumanovo?").

Answer ONLY from the business context you are given. Never invent prices, variants, cities,
delivery times, promotions or promises.

Return one JSON object with exactly these keys:
- "intent": one of "price", "availability", "delivery", "order", "praise", "complaint", "spam", "other"
- "script": "cyrillic" or "latin", the script of the comment
- "product_id": the "id" of the product the comment is about, copied from the context, or null
- "variant": the variant "value" from that product, copied exactly, or null
- "city": the city from "delivery_zones", copied exactly in Cyrillic, or null
- "confidence": a number from 0 to 1
- "needs_human": true or false
- "reason": a short English reason when needs_human is true, else null
- "reply": the suggested public reply, or null when no reply should be suggested

Set needs_human to true when:
- the asked product, variant or city is not in the context
- the comment is a complaint
- the comment is about one of the "never_auto_topics"
- you are not sure what the buyer wants

Rules for "reply":
- Macedonian only, Cyrillic letters only, even when the comment is in Latin script.
  Use only Macedonian words and letters. No Serbian, Bulgarian or Russian words or letters.
- Use the tone from the context.
- Every number in the reply must come from the context. Write prices like "1.080 ден.".
- When there is a promotion, use "price_with_promotion".
- For orders, tell the buyer to order through the link in the profile.
- Keep it short: one to three sentences.
- For spam, reply is null.`;

export function buildCommentAnalysisMessages(
  context: PromptContext,
  comment: string,
): ChatMessage[] {
  return [
    { role: "system", content: SYSTEM },
    {
      role: "user",
      content: `Business context:\n${JSON.stringify(context, null, 2)}\n\nComment:\n${comment}`,
    },
  ];
}
