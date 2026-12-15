import { describe, expect, it } from "vitest";
import type { PromptContext } from "./context.ts";
import type { CommentAnalysisJson } from "./schemas/comment-analysis.ts";
import { numbersIn, postValidate } from "./validate.ts";

const context: PromptContext = {
  business: "Цвеќарница Демо",
  tone: "formal, address the buyer with Вие",
  products: [
    {
      id: "p1",
      name: "Букет 15 рози",
      description: null,
      price: 1080,
      price_with_promotion: null,
      promotion: null,
      in_stock: true,
      variants: [
        {
          attribute: "color",
          value: "црвени",
          price: 1080,
          price_with_promotion: null,
          in_stock: true,
        },
      ],
    },
    {
      id: "p2",
      name: "Rafaello кутија",
      description: null,
      price: 450,
      price_with_promotion: null,
      promotion: null,
      in_stock: true,
      variants: [],
    },
  ],
  delivery_zones: [
    { city: "Куманово", price: 150, delivery_time: "истиот ден", mentioned_in_comment: true },
  ],
  faq: [],
  never_auto_topics: ["рекламации"],
};

const good: CommentAnalysisJson = {
  intent: "price",
  script: "latin",
  product_id: "p1",
  variant: "црвени",
  city: "Куманово",
  confidence: 0.92,
  needs_human: false,
  reason: null,
  reply: "Здраво! Букет 15 рози е 1.080 ден. Доставата до Куманово е 150 ден., истиот ден.",
};

describe("postValidate", () => {
  it("keeps a correct analysis", () => {
    const result = postValidate(good, context);
    expect(result).toMatchObject({
      productId: "p1",
      variant: "црвени",
      city: "Куманово",
      needsHuman: false,
      reason: null,
    });
    expect(result.reply).toBe(good.reply);
  });

  it("sends an unknown product to a human", () => {
    const result = postValidate({ ...good, product_id: "invented" }, context);
    expect(result.productId).toBeNull();
    expect(result.needsHuman).toBe(true);
  });

  it("sends a missing variant to a human (жолти рози)", () => {
    const result = postValidate({ ...good, variant: "жолти" }, context);
    expect(result.variant).toBeNull();
    expect(result.needsHuman).toBe(true);
    expect(result.reason).toContain("variant");
  });

  it("sends a city outside the delivery zones to a human", () => {
    const result = postValidate({ ...good, intent: "delivery", city: "Струмица" }, context);
    expect(result.city).toBeNull();
    expect(result.needsHuman).toBe(true);
  });

  it("always sends complaints to a human", () => {
    expect(postValidate({ ...good, intent: "complaint" }, context).needsHuman).toBe(true);
  });

  it("drops a reply with Latin letters", () => {
    const result = postValidate({ ...good, reply: "Zdravo! Букет е 1.080 ден." }, context);
    expect(result.reply).toBeNull();
    expect(result.needsHuman).toBe(true);
  });

  it("allows Latin brand names from the knowledge base", () => {
    const result = postValidate(
      { ...good, product_id: "p2", variant: null, reply: "Rafaello кутија е 450 ден." },
      context,
    );
    expect(result.reply).toBe("Rafaello кутија е 450 ден.");
    expect(result.needsHuman).toBe(false);
  });

  it("drops a reply with letters that are not Macedonian", () => {
    const result = postValidate({ ...good, reply: "Ћао! Букет е 1.080 ден." }, context);
    expect(result.reply).toBeNull();
  });

  it("drops a reply with a number that is not in the context", () => {
    const result = postValidate({ ...good, reply: "Букет 15 рози е 990 ден." }, context);
    expect(result.reply).toBeNull();
    expect(result.reason).toContain("number");
  });
});

describe("numbersIn", () => {
  it("removes thousands separators", () => {
    expect(numbersIn("1.080 ден. и 1,500 и 15")).toEqual(["1080", "1500", "15"]);
  });
});
