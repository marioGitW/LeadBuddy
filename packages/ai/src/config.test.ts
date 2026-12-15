import { describe, expect, it } from "vitest";
import { loadAiConfig } from "./config.ts";

describe("loadAiConfig", () => {
  it("has no providers without keys", () => {
    expect(loadAiConfig({}).providers).toEqual([]);
  });

  it("needs both key and model, and puts Gemini first", () => {
    const config = loadAiConfig({
      GROQ_API_KEY: "g",
      GROQ_MODEL: "groq-model",
      GEMINI_API_KEY: "k",
      GEMINI_MODEL: "gemini-model",
    });
    expect(config.providers.map((p) => p.name)).toEqual(["gemini", "groq"]);
    expect(loadAiConfig({ GEMINI_API_KEY: "k", GEMINI_MODEL: "" }).providers).toEqual([]);
  });

  it("uses the defaults from TECH.md", () => {
    const config = loadAiConfig({});
    expect(config.timeoutMs).toBe(15_000);
    expect(config.dailyLimitPerBusiness).toBe(500);
  });
});
