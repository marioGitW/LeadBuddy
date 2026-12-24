/** "2026-12-24" becomes "24.12.2026". */
export function formatDay(day: string): string {
  return day.split("-").reverse().join(".");
}

/** Whole денари with a dot for thousands, as in AI replies: 1080 becomes "1.080 ден.". */
export function formatMkd(amount: number): string {
  return `${String(amount).replace(/\B(?=(\d{3})+$)/g, ".")} ден.`;
}
