import { z } from "zod";
import { requiredText } from "@/lib/validation";

/** What a user can do with a comment (PRD.md AC-C10). Approving sends the suggestion as `text`. */
export const commentActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("reply"), text: requiredText(1000, "Внесете одговор.") }),
  z.object({ action: z.literal("hide") }),
  z.object({ action: z.literal("ignore") }),
]);

export type CommentAction = z.input<typeof commentActionSchema>;
