import { z } from "zod";

/** The JSON the model must return for a comment (TECH.md section 5.2). */
export const CommentAnalysisSchema = z.object({
  intent: z.enum([
    "price",
    "availability",
    "delivery",
    "order",
    "praise",
    "complaint",
    "spam",
    "other",
  ]),
  script: z.enum(["cyrillic", "latin"]),
  product_id: z.string().nullable(),
  variant: z.string().nullable(),
  city: z.string().nullable(),
  confidence: z.number().min(0).max(1),
  needs_human: z.boolean(),
  reason: z.string().nullable(),
  reply: z.string().nullable(),
});

export type CommentAnalysisJson = z.infer<typeof CommentAnalysisSchema>;
