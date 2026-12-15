import type { ChatMessage } from "../provider.ts";

export const ORDER_EXTRACTION_PROMPT_VERSION = "order-extraction@1";

const SYSTEM = `You read a private Instagram message from a buyer in North Macedonia who wants to
order. The message is in Macedonian, in Cyrillic or Latin script.

Return one JSON object with exactly these keys:
- "address": the delivery address as written, or null
- "phone": the phone number as written, or null
- "day": the delivery day as written, or null
- "missing": the list of the keys above that are null

Copy values from the message. Never guess or invent a value.`;

export function buildOrderExtractionMessages(message: string): ChatMessage[] {
  return [
    { role: "system", content: SYSTEM },
    { role: "user", content: `Message:\n${message}` },
  ];
}
