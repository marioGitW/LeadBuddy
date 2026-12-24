import { z } from "zod";

const MAX_NUMBER = 10_000_000;

const wholeNumber = (message: string) =>
  z.number({ error: message }).int(message).max(MAX_NUMBER, "Бројот е преголем.");

// As typed, in Cyrillic and Latin (PRD.md AC-S3). Empty and repeated ones are dropped.
const aliases = z
  .array(z.string())
  .transform((list) => [...new Set(list.map((alias) => alias.trim()).filter(Boolean))])
  .refine((list) => list.length <= 30, "Внесете најмногу 30 имиња.")
  .refine(
    (list) => list.every((alias) => alias.length <= 60),
    "Едно име може да има најмногу 60 знаци.",
  );

const variantSchema = z.object({
  id: z.uuid().optional(),
  attribute: z.enum(["color", "size"], { error: "Изберете боја или големина." }),
  value: z
    .string({ error: "Внесете вредност." })
    .trim()
    .min(1, "Внесете вредност.")
    .max(60, "Вредноста може да има најмногу 60 знаци."),
  aliases,
  priceDelta: wholeNumber("Внесете цел број, на пример 0."),
  stock: wholeNumber("Внесете цел број или оставете празно.")
    .min(0, "Залихата не може да биде под 0.")
    .nullable(),
});

/** What the product form sends and the products API accepts. */
export const productSchema = z
  .object({
    name: z
      .string({ error: "Внесете име." })
      .trim()
      .min(1, "Внесете име.")
      .max(120, "Името може да има најмногу 120 знаци."),
    description: z
      .string()
      .trim()
      .max(2000, "Описот може да има најмногу 2000 знаци.")
      .nullable()
      .transform((text) => text || null),
    price: wholeNumber("Внесете ја цената како цел број.").min(0, "Цената не може да биде под 0."),
    stock: wholeNumber("Внесете ја залихата како цел број.").min(
      0,
      "Залихата не може да биде под 0.",
    ),
    aliases,
    variants: z.array(variantSchema).max(50, "Внесете најмногу 50 варијанти."),
  })
  .superRefine((product, ctx) => {
    const seen = new Set<string>();
    product.variants.forEach((variant, index) => {
      const key = `${variant.attribute}:${variant.value.toLowerCase()}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["variants", index, "value"],
          message: "Оваа варијанта веќе ја внесовте.",
        });
      }
      seen.add(key);
      if (product.price + variant.priceDelta < 0) {
        ctx.addIssue({
          code: "custom",
          path: ["variants", index, "priceDelta"],
          message: "Цената на варијантата не може да биде под 0.",
        });
      }
    });
  });

export const archiveSchema = z.object({ archived: z.boolean() });
