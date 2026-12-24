import { expect, it } from "vitest";
import { formatMkd } from "./format";

it("formats whole денари", () => {
  expect([0, 750, 1080, 1234567, -1080].map(formatMkd)).toEqual([
    "0 ден.",
    "750 ден.",
    "1.080 ден.",
    "1.234.567 ден.",
    "-1.080 ден.",
  ]);
});
