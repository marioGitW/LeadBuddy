import { z } from "zod";
import { requiredText, wholeNumber } from "@/lib/validation";

// What the forms for delivery zones, promotions and rules send to the API.

export const deliveryZoneSchema = z.object({
  // Replies are only in Cyrillic, so the city must be too (DB.md section 3.1).
  city: requiredText(60, "Внесете град.").regex(
    /^\p{Script=Cyrillic}[\p{Script=Cyrillic}\s.'-]*$/u,
    "Внесете го градот на кирилица.",
  ),
  price: wholeNumber("Внесете ја цената како цел број.").min(0, "Цената не може да биде под 0."),
  deliveryTime: requiredText(60, "Внесете време на достава."),
});

const day = z.iso
  .date("Изберете датум.")
  .refine((value) => value >= "2020-01-01" && value <= "2100-12-31", "Проверете ја годината.");

export const promotionSchema = z
  .object({
    title: requiredText(120, "Внесете име."),
    productId: z.uuid("Изберете производ.").nullable(),
    discountType: z.enum(["percent", "amount"], { error: "Изберете вид попуст." }),
    discountValue: wholeNumber("Внесете го попустот како цел број.").min(
      1,
      "Попустот мора да биде поголем од 0.",
    ),
    startsOn: day,
    endsOn: day,
    /** Overlapping promotions the owner agreed to replace. */
    replaceIds: z.array(z.uuid()).max(100).default([]),
  })
  .superRefine((promotion, ctx) => {
    if (promotion.discountType === "percent" && promotion.discountValue > 100) {
      ctx.addIssue({
        code: "custom",
        path: ["discountValue"],
        message: "Попустот може да биде најмногу 100%.",
      });
    }
    if (promotion.endsOn < promotion.startsOn) {
      ctx.addIssue({
        code: "custom",
        path: ["endsOn"],
        message: "Последниот ден не може да биде пред првиот.",
      });
    }
  })
  .transform(({ discountType, discountValue, replaceIds, ...promotion }) => ({
    promotion: {
      ...promotion,
      discountPercent: discountType === "percent" ? discountValue : null,
      discountAmount: discountType === "amount" ? discountValue : null,
    },
    replaceIds,
  }));

export const kbRuleSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("faq"),
    topic: requiredText(200, "Внесете прашање."),
    answer: requiredText(1000, "Внесете одговор."),
  }),
  z
    .object({ type: z.literal("never_auto"), topic: requiredText(200, "Внесете тема.") })
    .transform((rule) => ({ ...rule, answer: null })),
]);
