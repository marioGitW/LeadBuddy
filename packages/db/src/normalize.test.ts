import { describe, expect, it } from "vitest";
import { buildAliasesNormalized, normalizeText } from "./normalize.js";

describe("normalizeText", () => {
  it("maps Cyrillic and Latin spellings to the same form", () => {
    expect(normalizeText("Букет")).toBe("buket");
    expect(normalizeText("buket")).toBe("buket");
    expect(normalizeText("Куманово")).toBe(normalizeText("kumanovo"));
  });

  it("maps ц and ч to c and ш to s", () => {
    expect(normalizeText("црвени")).toBe("crveni");
    expect(normalizeText("чини")).toBe("cini");
    expect(normalizeText("шал")).toBe("sal");
  });

  it("treats Latin digraphs and diacritics like the Cyrillic letter", () => {
    expect(normalizeText("chini")).toBe(normalizeText("чини"));
    expect(normalizeText("čini")).toBe(normalizeText("чини"));
    expect(normalizeText("shal")).toBe(normalizeText("шал"));
    expect(normalizeText("kjerka")).toBe(normalizeText("ќерка"));
    expect(normalizeText("Ѓорѓи")).toBe(normalizeText("Gjorgji"));
    expect(normalizeText("љубов")).toBe(normalizeText("ljubov"));
  });

  it("drops punctuation and extra spaces", () => {
    expect(normalizeText("  Колку чини букетот,   до Куманово?? ")).toBe(
      "kolku cini buketot do kumanovo",
    );
  });

  it("matches the PRD example comment", () => {
    expect(normalizeText("kolku cini buketot so crveni ruzi do kumanovo?")).toBe(
      "kolku cini buketot so crveni ruzi do kumanovo",
    );
  });
});

describe("buildAliasesNormalized", () => {
  it("joins name and aliases without duplicates", () => {
    expect(buildAliasesNormalized("Букет 15 рози", ["букет", "buket", "рози", "rozi"])).toBe(
      "buket 15 rozi buket rozi",
    );
  });
});
