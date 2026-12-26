import { z } from "zod";
import { cleanUsername, IG_USERNAME, requiredText } from "@/lib/validation";

const testAccounts = z
  .array(z.string())
  .transform((list) => [...new Set(list.map(cleanUsername).filter(Boolean))])
  .superRefine((list, ctx) => {
    const wrong = list.filter((username) => !IG_USERNAME.test(username));
    if (wrong.length > 0) {
      ctx.addIssue({
        code: "custom",
        message: `Ова не е корисничко име на Instagram: ${wrong.slice(0, 3).join(", ")}`,
      });
    }
    if (list.length > 50) {
      ctx.addIssue({ code: "custom", message: "Внесете најмногу 50 тест сметки." });
    }
  });

/** What the settings form sends and the settings API accepts. */
export const settingsSchema = z.object({
  name: requiredText(120, "Внесете име."),
  tone: z.enum(["formal", "informal"], { error: "Изберете тон." }),
  automationLevel: z.literal([1, 2, 3], { error: "Изберете ниво." }),
  privateRepliesEnabled: z.boolean(),
  testAccounts,
});
