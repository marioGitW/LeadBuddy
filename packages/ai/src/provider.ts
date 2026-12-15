import OpenAI from "openai";
import type { AiCallStatus } from "@leadbuddy/db";
import type { ProviderConfig, ProviderName } from "./config.ts";

export type ChatMessage = { role: "system" | "user"; content: string };

export type Completion = {
  content: string;
  inputTokens: number | null;
  outputTokens: number | null;
};

/** One OpenAI-compatible chat endpoint (Gemini or Groq). Tests use a fake. */
export interface Provider {
  name: ProviderName;
  model: string;
  complete(messages: ChatMessage[]): Promise<Completion>;
}

export function createProvider(config: ProviderConfig, timeoutMs: number): Provider {
  const client = new OpenAI({
    apiKey: config.apiKey,
    baseURL: config.baseUrl,
    timeout: timeoutMs,
    // Fallback and retries are decided here, not inside the SDK (TECH.md section 5.1).
    maxRetries: 0,
  });
  return {
    name: config.name,
    model: config.model,
    async complete(messages) {
      const response = await client.chat.completions.create({
        model: config.model,
        messages,
        temperature: 0.2,
        response_format: { type: "json_object" },
      });
      return {
        content: response.choices[0]?.message?.content ?? "",
        inputTokens: response.usage?.prompt_tokens ?? null,
        outputTokens: response.usage?.completion_tokens ?? null,
      };
    },
  };
}

/**
 * How a failed request is logged, and whether to switch provider: network errors, 5xx,
 * 429 and timeouts switch to the next provider (TECH.md section 5.1).
 */
export function classifyError(error: unknown): { status: AiCallStatus; switchProvider: boolean } {
  if (error instanceof OpenAI.APIConnectionTimeoutError) {
    return { status: "timeout", switchProvider: true };
  }
  if (error instanceof OpenAI.APIConnectionError) {
    return { status: "error", switchProvider: true };
  }
  if (error instanceof OpenAI.APIError) {
    if (error.status === 429) return { status: "rate_limited", switchProvider: true };
    if (typeof error.status === "number" && error.status >= 500) {
      return { status: "error", switchProvider: true };
    }
    return { status: "error", switchProvider: false };
  }
  if (error instanceof Error && error.name === "AbortError") {
    return { status: "timeout", switchProvider: true };
  }
  return { status: "error", switchProvider: true };
}
