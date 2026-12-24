import { describe, expect, it } from "vitest";
import { productSchema } from "./product-schema";

const variant = { attribute: "color", value: "црвени", aliases: [], priceDelta: 0, stock: null };
const product = {
  name: "Букет",
  description: "",
  price: 1080,
  stock: 5,
  aliases: [],
  variants: [],
};

function errorPaths(input: unknown): string[] {
  const result = productSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join("."));
}

describe("productSchema", () => {
  it("cleans up text and aliases", () => {
    const parsed = productSchema.parse({
      ...product,
      name: "  Букет ",
      aliases: [" букет", "buket", "", "букет "],
    });
    expect(parsed).toMatchObject({
      name: "Букет",
      description: null,
      aliases: ["букет", "buket"],
    });
  });

  it("rejects missing, negative and decimal numbers", () => {
    expect(errorPaths({ ...product, price: null, stock: -1 })).toEqual(["price", "stock"]);
    expect(errorPaths({ ...product, price: 10.5 })).toEqual(["price"]);
  });

  it("rejects the same variant twice, in any letter case", () => {
    expect(
      errorPaths({ ...product, variants: [variant, { ...variant, value: " Црвени" }] }),
    ).toEqual(["variants.1.value"]);
    expect(
      errorPaths({ ...product, variants: [variant, { ...variant, attribute: "size" }] }),
    ).toEqual([]);
  });

  it("allows a cheaper variant, but not a price under zero", () => {
    expect(errorPaths({ ...product, variants: [{ ...variant, priceDelta: -1080 }] })).toEqual([]);
    expect(errorPaths({ ...product, variants: [{ ...variant, priceDelta: -1081 }] })).toEqual([
      "variants.0.priceDelta",
    ]);
  });
});
