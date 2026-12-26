import { z } from "zod";
import { igUsername } from "@/lib/validation";

/** "ordered" is missing on purpose: only an order sets it. */
export const leadStatusSchema = z.object({
  status: z.enum(["new", "contacted", "lost"], { error: "Изберете состојба." }),
});

/** The lead to merge with is chosen by its Instagram username. */
export const mergeLeadsSchema = z.object({ username: igUsername });
