import { describe, expect, it } from "vitest";
import { skopjeDay, skopjeDayStart, startOfSkopjeDay } from "./skopje-day.ts";

describe("skopjeDayStart", () => {
  it("gives midnight in Skopje, also after the last day of a month or year", () => {
    expect(skopjeDayStart("2026-12-31").toISOString()).toBe("2026-12-30T23:00:00.000Z");
    expect(skopjeDayStart("2026-12-31", 1).toISOString()).toBe("2026-12-31T23:00:00.000Z");
    expect(skopjeDayStart("2026-07-31", 1).toISOString()).toBe("2026-07-31T22:00:00.000Z");
  });

  it("is right for every day of a year, with both clock changes", () => {
    for (let i = 0; i < 365; i++) {
      const start = skopjeDayStart("2026-01-01", i);
      const day = skopjeDay(start);
      expect(skopjeDayStart(day)).toEqual(start);
      expect(skopjeDay(new Date(start.getTime() - 1))).not.toBe(day);
    }
  });
});

describe("startOfSkopjeDay", () => {
  it("is still midnight after the clock changes in the morning", () => {
    expect(startOfSkopjeDay(new Date("2026-03-29T10:00:00Z")).toISOString()).toBe(
      "2026-03-28T23:00:00.000Z",
    );
    expect(startOfSkopjeDay(new Date("2026-10-25T10:00:00Z")).toISOString()).toBe(
      "2026-10-24T22:00:00.000Z",
    );
  });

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
