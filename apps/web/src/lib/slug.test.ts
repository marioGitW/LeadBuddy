import { describe, expect, it } from "vitest";
import { registerSchema } from "./register-schema";
import { suggestSlug } from "./slug";

describe("suggestSlug", () => {
  it("makes a Latin address from a Macedonian name", () => {
    expect(suggestSlug("Цвеќарница Роза")).toBe("cvekarnica-roza");
    expect(suggestSlug("  Џем & Чај, Ѓорче 2! ")).toBe("dzem-caj-gorce-2");
    expect(suggestSlug("Студио Štrik")).toBe("studio-strik");
    expect(suggestSlug("!!!")).toBe("");
  });

  it("always suggests an address the server accepts", () => {
    const names = ["Цвеќарница Роза", "а".repeat(39) + " б в г", "Кафе-бар „Ѕвезда“", "Љуба 1&1"];
    for (const businessName of names) {
      const result = registerSchema.shape.slug.safeParse(suggestSlug(businessName));
      expect([businessName, result.error?.issues ?? []]).toEqual([businessName, []]);
    }
  });
});
