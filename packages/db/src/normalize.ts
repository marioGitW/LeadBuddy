// Text normalization from TECH.md section 5.4. Cyrillic and Latin spellings of the same
// Macedonian word map to the same lowercase Latin form, so "букет", "buket" and "БУКЕТ"
// all become "buket". Used for product aliases, city names and comment matching.

const LATIN_DIGRAPHS: ReadonlyArray<readonly [RegExp, string]> = [
  [/dzh/g, "dz"],
  [/ch/g, "c"],
  [/sh/g, "s"],
  [/zh/g, "z"],
  [/kj/g, "k"],
  [/gj/g, "g"],
  [/lj/g, "l"],
  [/nj/g, "n"],
];

const CYRILLIC_TO_LATIN: Readonly<Record<string, string>> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  ѓ: "g",
  е: "e",
  ж: "z",
  з: "z",
  ѕ: "dz",
  и: "i",
  ј: "j",
  к: "k",
  л: "l",
  љ: "l",
  м: "m",
  н: "n",
  њ: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  ќ: "k",
  у: "u",
  ф: "f",
  х: "h",
  ц: "c",
  ч: "c",
  џ: "dz",
  ш: "s",
};

/** Lowercase, transliterate to plain Latin, drop punctuation and collapse spaces. */
export function normalizeText(input: string): string {
  let text = input.toLowerCase();

  // Latin spellings first, so Cyrillic letters are not affected (č, š, ž lose their marks below).
  text = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  // NFD splits ѓ and ќ into г/к plus a combining mark, which the line above removes.
  for (const [pattern, replacement] of LATIN_DIGRAPHS) {
    text = text.replace(pattern, replacement);
  }
  text = text.replace(/đ/g, "d");

  text = Array.from(text, (char) => CYRILLIC_TO_LATIN[char] ?? char).join("");

  return text
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** The value stored in `products.aliases_normalized`: name and aliases, normalized, unique. */
export function buildAliasesNormalized(name: string, aliases: readonly string[]): string {
  const words = [name, ...aliases].map(normalizeText).filter((value) => value.length > 0);
  return [...new Set(words)].join(" ");
}
