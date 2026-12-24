import { describe, expect, it } from "vitest";
import { reasonText } from "./comment-labels";

describe("reasonText", () => {
  it("explains the reasons from our code and the demo data", () => {
    const fallback = reasonText(null);
    for (const reason of [
      "ai_limit",
      "ai_failed",
      "ai_not_configured",
      "complaint",
      "never_auto topic",
      "product not in knowledge base",
      "unknown product",
      "variant not in knowledge base",
      "city not in delivery zones",
      "delivery city unknown",
      "reply has a number not in the context",
    ]) {
      expect([reason, reasonText(reason)]).not.toEqual([reason, fallback]);
    }
    expect(reasonText("variant not in knowledge base")).toContain("варијанта");
    expect(reasonText("The buyer's question is unclear")).toBe(fallback);
  });

  it("never shows English text", () => {
    for (const reason of ["ai_limit", "complaint, missing data", "something else", null]) {
      expect(reasonText(reason)).not.toMatch(/[a-z]/i);
    }
  });
});
