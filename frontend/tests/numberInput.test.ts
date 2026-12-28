import { describe, expect, it } from "vitest";
import { parseAmountInput, sanitizeAmountInput } from "../src/utils/numberInput";

describe("montos escritos a mano", () => {
  it.each([
    ["1500", 1500],
    ["1,500", 1500],
    ["1,234,567.89", 1234567.89],
    ["12.50", 12.5],
    [".5", 0.5],
    ["$1,500.00", 1500],
  ])("«%s» vale %d", (raw, expected) => {
    expect(parseAmountInput(sanitizeAmountInput(raw))).toBe(expected);
  });

  it.each(["12,50", "1,5000", "1500,000", ",500", "1,,500", "1.500,50", "1.500.000", ""])("«%s» no se adivina", (raw) => {
    expect(parseAmountInput(sanitizeAmountInput(raw))).toBeNaN();
  });
});
