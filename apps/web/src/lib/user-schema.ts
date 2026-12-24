import { z } from "zod";
import { requiredText } from "@/lib/validation";

// bcrypt reads only the first 72 bytes, and a Cyrillic letter takes two.
const fitsBcrypt = (password: string) => new TextEncoder().encode(password).length <= 72;

export const newPassword = z
  .string({ error: "Внесете лозинка." })
  .min(8, "Лозинката мора да има најмалку 8 знаци.")
  .refine(fitsBcrypt, "Лозинката е предолга.");

export const repeatPassword = z.string({ error: "Повторете ја лозинката." });

/** Options for the `refine` of a form that asks for a new password twice. */
export const REPEAT_CHECK = {
  path: ["repeatPassword"],
  message: "Лозинките не се исти.",
  // Also when another field is wrong, so all errors show at once.
  when: ({ value }: { value: unknown }) => typeof value === "object" && value !== null,
};

/** Saved in lowercase (DB.md section 3.1), so login works in any letter case. */
export const email = z
  .string({ error: "Внесете е-пошта." })
  .trim()
  .toLowerCase()
  .max(254, "Е-поштата е предолга.")
  .pipe(z.email("Внесете точна е-пошта."));

const user = z.object({
  name: requiredText(120, "Внесете име."),
  email,
  role: z.enum(["owner", "employee"], { error: "Изберете улога." }),
});

export const newUserSchema = user.extend({ password: newPassword });

/** An empty password keeps the current one. */
export const changedUserSchema = user.extend({
  password: z
    .literal("")
    .transform(() => null)
    .or(newPassword),
});

/** A user changing their own password. */
export const ownPasswordSchema = z
  .object({
    currentPassword: z
      .string({ error: "Внесете ја сегашната лозинка." })
      .min(1, "Внесете ја сегашната лозинка."),
    newPassword,
    repeatPassword,
  })
  .refine((form) => form.newPassword === form.repeatPassword, REPEAT_CHECK);
