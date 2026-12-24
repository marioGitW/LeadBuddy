// Calendar days in Europe/Skopje. A day is written as "2026-12-24", an instant is a UTC Date.

const FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Skopje",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function wallClock(instant: Date) {
  const parts = FORMAT.formatToParts(instant);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    day: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${get("hour")}:${get("minute")}:${get("second")}`,
  };
}

/** The calendar day in Skopje at this instant. */
export function skopjeDay(instant: Date): string {
  return wallClock(instant).day;
}

/** Midnight in Skopje at the start of a day, or of the day `addDays` later. */
export function skopjeDayStart(day: string, addDays = 0): Date {
  const utcMidnight = new Date(`${day}T00:00:00Z`);
  utcMidnight.setUTCDate(utcMidnight.getUTCDate() + addDays);
  // Clocks change at 01:00 UTC, so the offset at UTC midnight is also the offset at local midnight.
  const local = wallClock(utcMidnight);
  const offsetMs = Date.parse(`${local.day}T${local.time}Z`) - utcMidnight.getTime();
  return new Date(utcMidnight.getTime() - offsetMs);
}

/** Start of the current day in Skopje (daily AI limit, TECH.md section 5.1). */
export function startOfSkopjeDay(now: Date): Date {
  return skopjeDayStart(skopjeDay(now));
}
