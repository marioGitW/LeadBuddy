import { normalizeText } from "@leadbuddy/db/normalize";

export const SLUG_MAX = 40;

/** An order page address from a business name: "Цвеќарница Роза" becomes "cvekarnica-roza". */
export function suggestSlug(name: string): string {
  return normalizeText(name).replaceAll(" ", "-").slice(0, SLUG_MAX).replace(/-+$/, "");
}
