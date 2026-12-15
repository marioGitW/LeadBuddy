import type { PromptContext } from "./context.ts";
import type { CommentAnalysisJson } from "./schemas/comment-analysis.ts";
import type { CommentAnalysis } from "./types.ts";

// Macedonian Cyrillic alphabet, both cases.
const MACEDONIAN = "абвгдѓежзѕијклљмнњопрстќуфхцчџш";
const CYRILLIC = /[\u0400-\u04FF]/;

/** Digits in a text, with thousands separators removed ("1.080" becomes "1080"). */
export function numbersIn(text: string): string[] {
  return (text.match(/\d[\d.,]*\d|\d/g) ?? []).map((n) => n.replace(/[.,]/g, ""));
}

/** Why a reply breaks the rules in TECH.md section 5.2, or null if it is fine. */
export function replyProblem(reply: string, context: PromptContext): string | null {
  // Latin words are allowed only when they are part of a product name (brand names).
  const brandWords = new Set(
    context.products
      .flatMap((p) => p.name.match(/[A-Za-z][A-Za-z0-9-]*/g) ?? [])
      .map((w) => w.toLowerCase()),
  );
  const latinWords = reply.match(/[A-Za-z][A-Za-z0-9-]*/g) ?? [];
  if (latinWords.some((w) => !brandWords.has(w.toLowerCase()))) return "reply has latin letters";

  for (const char of reply.toLowerCase()) {
    if (CYRILLIC.test(char) && !MACEDONIAN.includes(char))
      return "reply has non-macedonian letters";
  }

  const allowed = new Set(numbersIn(JSON.stringify(context)));
  if (numbersIn(reply).some((n) => !allowed.has(n))) return "reply has a number not in the context";
  return null;
}

/**
 * Checks the model output against the business context in code, because the model is not
 * trusted (TECH.md section 5.2). Anything that does not hold goes to a human.
 */
export function postValidate(raw: CommentAnalysisJson, context: PromptContext): CommentAnalysis {
  let needsHuman = raw.needs_human;
  const reasons: string[] = raw.reason ? [raw.reason] : [];
  const flag = (reason: string) => {
    needsHuman = true;
    reasons.push(reason);
  };

  const product = raw.product_id
    ? context.products.find((p) => p.id === raw.product_id)
    : undefined;
  if (raw.product_id && !product) flag("product not in knowledge base");

  let variant = raw.variant;
  if (variant && !product?.variants.some((v) => v.value === variant)) {
    flag("variant not in knowledge base");
    variant = null;
  }

  let city = raw.city;
  if (city && !context.delivery_zones.some((z) => z.city === city)) {
    flag("city not in delivery zones");
    city = null;
  }
  if (raw.intent === "delivery" && !city) flag("delivery city unknown");

  if (raw.intent === "complaint") flag("complaint");

  let reply = raw.reply?.trim() || null;
  if (reply) {
    const problem = replyProblem(reply, context);
    if (problem) {
      flag(problem);
      reply = null;
    }
  }

  return {
    intent: raw.intent,
    script: raw.script,
    productId: product ? product.id : null,
    variant,
    city,
    confidence: raw.confidence,
    needsHuman,
    reason: needsHuman ? [...new Set(reasons)].join(", ") || "needs human" : null,
    reply,
  };
}
