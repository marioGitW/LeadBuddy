import { z } from "zod";

/** Address, phone and day from a tester's message (TECH.md section 5.2). */
export const OrderExtractionSchema = z.object({
  address: z.string().nullable(),
  phone: z.string().nullable(),
  day: z.string().nullable(),
  missing: z.array(z.enum(["address", "phone", "day"])),
});
