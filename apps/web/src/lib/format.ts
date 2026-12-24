/** Whole денари with a dot for thousands, as in AI replies: 1080 becomes "1.080 ден.". */
export function formatMkd(amount: number): string {
  return `${String(amount).replace(/\B(?=(\d{3})+$)/g, ".")} ден.`;
}
