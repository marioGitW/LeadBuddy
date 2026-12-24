import { z } from "zod";

const MAX_NUMBER = 10_000_000;

/** `message` is shown when the value is missing or is not a whole number. */
export const wholeNumber = (message: string) =>
  z.number({ error: message }).int(message).max(MAX_NUMBER, "Бројот е преголем.");

/** Trimmed text that cannot be empty. */
export const requiredText = (max: number, message: string) =>
  z.string({ error: message }).trim().min(1, message).max(max, `Внесете најмногу ${max} знаци.`);
