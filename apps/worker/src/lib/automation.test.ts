import { describe, expect, it } from "vitest";
import { decideAutomation } from "./automation.ts";

const base = { confidence: 0.9, needsHuman: false, hasReply: true, threshold: 0.85 };

describe("decideAutomation", () => {
  it("level 1 never sends anything", () => {
    for (const intent of ["price", "praise", "spam"] as const) {
      expect(decideAutomation({ ...base, level: 1, intent })).toBe("wait");
    }
  });

  it("level 2 replies to praise and hides spam only", () => {
    expect(decideAutomation({ ...base, level: 2, intent: "praise" })).toBe("auto_reply");
    expect(decideAutomation({ ...base, level: 2, intent: "spam" })).toBe("auto_hide");
    expect(decideAutomation({ ...base, level: 2, intent: "price" })).toBe("wait");
  });

  it("level 3 replies to any intent", () => {
    expect(decideAutomation({ ...base, level: 3, intent: "price" })).toBe("auto_reply");
    expect(decideAutomation({ ...base, level: 3, intent: "delivery" })).toBe("auto_reply");
    expect(decideAutomation({ ...base, level: 3, intent: "spam" })).toBe("auto_hide");
  });

  it("complaints and needs_human always wait, even at level 3", () => {
    expect(decideAutomation({ ...base, level: 3, intent: "complaint", confidence: 0.99 })).toBe(
      "wait",
    );
    expect(decideAutomation({ ...base, level: 3, intent: "price", needsHuman: true })).toBe("wait");
  });

  it("waits below the threshold", () => {
    expect(decideAutomation({ ...base, level: 3, intent: "price", confidence: 0.84 })).toBe("wait");
  });

  it("never uses a threshold below 0.85", () => {
    expect(
      decideAutomation({ ...base, level: 3, intent: "price", confidence: 0.8, threshold: 0.5 }),
    ).toBe("wait");
  });

  it("waits when there is no reply text", () => {
    expect(decideAutomation({ ...base, level: 3, intent: "price", hasReply: false })).toBe("wait");
  });
});
