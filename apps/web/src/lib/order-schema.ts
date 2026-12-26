import { z } from "zod";
import { igUsername, requiredText, wholeNumber } from "@/lib/validation";

export const MAX_QUANTITY = 99;

/** What a buyer sends from the order page (PRD.md AC-O5). It has no prices (AC-O6). */
export const orderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.uuid("Изберете производ."),
        variantId: z.uuid("Изберете варијанта.").nullable(),
        quantity: wholeNumber("Внесете количина како цел број.")
          .min(1, "Внесете барем 1.")
          .max(MAX_QUANTITY, `Внесете најмногу ${MAX_QUANTITY}.`),
      }),
    )
    .min(1, "Додадете барем еден производ.")
    .max(20, "Додадете најмногу 20 производи."),
  deliveryZoneId: z.uuid("Изберете град."),
  customerName: requiredText(120, "Внесете име и презиме."),
  phone: requiredText(30, "Внесете телефон.").refine((value) => {
    const digits = value.replace(/\D/g, "").length;
    return /^\+?[\d\s()/-]+$/.test(value) && digits >= 8 && digits <= 15;
  }, "Проверете го телефонот."),
  address: requiredText(200, "Внесете адреса."),
  igUsername,
});

export type OrderBody = z.input<typeof orderSchema>;

/** The answer to a saved order, with the prices from the server. */
export type OrderReceipt = {
  subtotal: number;
  discount: number;
  deliveryPrice: number;
  total: number;
};
