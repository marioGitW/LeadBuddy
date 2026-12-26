import { z } from "zod";

const MAX_NUMBER = 10_000_000;

/** `message` is shown when the value is missing or is not a whole number. */
export const wholeNumber = (message: string) =>
  z.number({ error: message }).int(message).max(MAX_NUMBER, "Бројот е преголем.");

/** Trimmed text that cannot be empty. */
export const requiredText = (max: number, message: string) =>
  z.string({ error: message }).trim().min(1, message).max(max, `Внесете најмногу ${max} знаци.`);

export const IG_USERNAME = /^[a-z0-9._]{1,30}$/;

/** Usernames are saved and compared in lowercase and without "@" (DB.md section 3). */
export const cleanUsername = (text: string) => text.trim().replace(/^@/, "").toLowerCase();

/** One Instagram username, typed with or without "@". */
export const igUsername = z
  .string({ error: "Внесете корисничко име на Instagram." })
  .transform(cleanUsername)
  .pipe(
    z
      .string()
      .min(1, "Внесете корисничко име на Instagram.")
      .regex(IG_USERNAME, "Ова не е корисничко име на Instagram."),
  );
