import { getKnowledgeContext, type PrismaClient } from "@leadbuddy/db";
import type { AiConfig } from "./config.ts";
import { toPromptContext } from "./context.ts";
import { buildCaptionMessages, CAPTIONS_PROMPT_VERSION } from "./prompts/captions.ts";
import {
  buildCommentAnalysisMessages,
  COMMENT_ANALYSIS_PROMPT_VERSION,
} from "./prompts/comment-analysis.ts";
import {
  buildOrderExtractionMessages,
  ORDER_EXTRACTION_PROMPT_VERSION,
} from "./prompts/order-extraction.ts";
import { createProvider, type Provider } from "./provider.ts";
import { runTask } from "./runner.ts";
import { CaptionSuggestionsSchema } from "./schemas/captions.ts";
import { CommentAnalysisSchema } from "./schemas/comment-analysis.ts";
import { OrderExtractionSchema } from "./schemas/order-extraction.ts";
import type { AiClient, AiResult } from "./types.ts";
import { postValidate, replyProblem } from "./validate.ts";

export type AiService = AiClient & {
  suggestCaptions(input: { businessId: string; productId: string }): Promise<AiResult<string[]>>;
};

/** The AI module: the only place that talks to AI providers (TECH.md section 1). */
export function createAiService(options: {
  db: PrismaClient;
  config: AiConfig;
  /** Tests pass fake providers. */
  providers?: Provider[];
  now?: () => Date;
}): AiService {
  const { db, config } = options;
  const now = options.now ?? (() => new Date());
  const providers =
    options.providers ?? config.providers.map((p) => createProvider(p, config.timeoutMs));
  const base = { db, providers, dailyLimit: config.dailyLimitPerBusiness, now };

  return {
    async analyzeComment({ businessId, commentId, text }) {
      const context = toPromptContext(await getKnowledgeContext(businessId, db, text, now()));
      const result = await runTask({
        ...base,
        task: "comment_analysis",
        promptVersion: COMMENT_ANALYSIS_PROMPT_VERSION,
        messages: buildCommentAnalysisMessages(context, text),
        schema: CommentAnalysisSchema,
        businessId,
        commentId,
      });
      if (!result.ok) return result;
      return { ...result, value: postValidate(result.value, context) };
    },

    async extractOrder({ businessId, dmMessageId, text }) {
      const result = await runTask({
        ...base,
        task: "order_extraction",
        promptVersion: ORDER_EXTRACTION_PROMPT_VERSION,
        messages: buildOrderExtractionMessages(text),
        schema: OrderExtractionSchema,
        businessId,
        dmMessageId,
      });
      if (!result.ok) return result;
      const v = result.value;
      // The missing list is recalculated in code, not trusted from the model.
      const missing = (["address", "phone", "day"] as const).filter((k) => !v[k]?.trim());
      return { ...result, value: { ...v, missing } };
    },

    async suggestCaptions({ businessId, productId }) {
      const product = await db.product.findFirstOrThrow({
        where: { id: productId, businessId, archivedAt: null },
        select: { name: true },
      });
      const k = await getKnowledgeContext(businessId, db, product.name, now());
      const context = toPromptContext({
        ...k,
        products: k.products.filter((p) => p.id === productId),
      });
      const result = await runTask({
        ...base,
        task: "captions",
        promptVersion: CAPTIONS_PROMPT_VERSION,
        messages: buildCaptionMessages(context),
        schema: CaptionSuggestionsSchema,
        businessId,
      });
      if (!result.ok) return result;
      // AC-P4: no price or promotion that is not in the knowledge base. Hashtags are not checked.
      const captions = result.value.captions;
      if (captions.some((c) => replyProblem(c.replace(/#\S+/g, ""), context))) {
        return { ok: false, reason: "ai_failed", aiCallId: result.aiCallId };
      }
      return { ...result, value: captions };
    },
  };
}
