/** "2026-12-24" becomes "24.12.2026". */
export function formatDay(day: string): string {
  return day.split("-").reverse().join(".");
}

/** Whole денари with a dot for thousands, as in AI replies: 1080 becomes "1.080 ден.". */
export function formatMkd(amount: number): string {
  return `${String(amount).replace(/\B(?=(\d{3})+$)/g, ".")} ден.`;
}

// The German format is the Macedonian one, "24.12.2026, 13:40", and every browser has it.
const DATE_TIME = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Skopje",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatDateTime(instant: Date): string {
  return DATE_TIME.format(instant);
}
