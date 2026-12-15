import { z } from "zod";

/** Exactly three caption suggestions (TECH.md section 5.2, PRD.md AC-P4). */
export const CaptionSuggestionsSchema = z.object({
  captions: z.array(z.string().min(1).max(2200)).length(3),
});
