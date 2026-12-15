import { describe, expect, it } from "vitest";
import { startOfSkopjeDay } from "./skopje-day.ts";

describe("startOfSkopjeDay", () => {
  it("uses UTC+1 in winter", () => {
    expect(startOfSkopjeDay(new Date("2026-12-15T15:30:00Z")).toISOString()).toBe(
      "2026-12-14T23:00:00.000Z",
    );
  });

  it("uses UTC+2 in summer", () => {
    expect(startOfSkopjeDay(new Date("2026-07-10T08:00:00Z")).toISOString()).toBe(
      "2026-07-09T22:00:00.000Z",
    );
  });

  it("counts 23:30 UTC as the next Skopje day", () => {
    expect(startOfSkopjeDay(new Date("2026-12-15T23:30:00Z")).toISOString()).toBe(
      "2026-12-15T23:00:00.000Z",
    );
  });
});
