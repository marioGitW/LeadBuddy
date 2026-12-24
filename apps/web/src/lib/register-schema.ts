import { z } from "zod";
import { SLUG_MAX } from "@/lib/slug";
import { email, newPassword, REPEAT_CHECK, repeatPassword } from "@/lib/user-schema";
import { requiredText } from "@/lib/validation";

/** What the registration form sends and the registration API accepts. */
export const registerSchema = z
  .object({
    businessName: requiredText(120, "Внесете име на бизнисот."),
    slug: z
      .string({ error: "Внесете адреса." })
      .trim()
      .toLowerCase()
      .min(1, "Внесете адреса.")
      .max(SLUG_MAX, `Внесете најмногу ${SLUG_MAX} знаци.`)
      .regex(
        /^[a-z0-9]+(-[a-z0-9]+)*$/,
        "Користете латинични букви, бројки и цртички, на пример: cvekarnica-roza",
      ),
    ownerName: requiredText(120, "Внесете го вашето име."),
    email,
    password: newPassword,
    repeatPassword,
  })
  .refine((form) => form.password === form.repeatPassword, REPEAT_CHECK);
