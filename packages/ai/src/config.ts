import { z } from "zod";

export type ProviderName = "gemini" | "groq";

export type ProviderConfig = {
  name: ProviderName;
  apiKey: string;
  baseUrl: string;
  model: string;
};

export type AiConfig = {
  /** Gemini first, Groq second (TECH.md section 5.1). Only providers with a key and a model. */
  providers: ProviderConfig[];
  timeoutMs: number;
  dailyLimitPerBusiness: number;
};

const optional = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() ? v.trim() : undefined));

const schema = z.object({
  GEMINI_API_KEY: optional,
  GEMINI_BASE_URL: z.url().default("https://generativelanguage.googleapis.com/v1beta/openai/"),
  GEMINI_MODEL: optional,
  GROQ_API_KEY: optional,
  GROQ_BASE_URL: z.url().default("https://api.groq.com/openai/v1"),
  GROQ_MODEL: optional,
  AI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120_000).default(15_000),
  AI_DAILY_LIMIT_PER_BUSINESS: z.coerce.number().int().min(0).default(500),
});

/** Model IDs always come from config, never from code (AGENTS.md section 6). */
export function loadAiConfig(env: NodeJS.ProcessEnv = process.env): AiConfig {
  const c = schema.parse(env);
  const providers: ProviderConfig[] = [];
  if (c.GEMINI_API_KEY && c.GEMINI_MODEL) {
    providers.push({
      name: "gemini",
      apiKey: c.GEMINI_API_KEY,
      baseUrl: c.GEMINI_BASE_URL,
      model: c.GEMINI_MODEL,
    });
  }
  if (c.GROQ_API_KEY && c.GROQ_MODEL) {
    providers.push({
      name: "groq",
      apiKey: c.GROQ_API_KEY,
      baseUrl: c.GROQ_BASE_URL,
      model: c.GROQ_MODEL,
    });
  }
  return {
    providers,
    timeoutMs: c.AI_TIMEOUT_MS,
    dailyLimitPerBusiness: c.AI_DAILY_LIMIT_PER_BUSINESS,
  };
}
