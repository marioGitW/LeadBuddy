// What the worker needs from the AI module. `@leadbuddy/ai` defines and implements it
// (TECH.md section 5). Without API keys the worker uses the mock in src/mocks/ai.ts.

export type {
  AiClient,
  AiFailureReason,
  AiResult,
  CommentAnalysis,
  OrderExtraction,
} from "@leadbuddy/ai";
