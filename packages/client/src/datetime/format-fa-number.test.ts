import { describe, expect, it } from "vitest";
import { formatFaNumber } from "./format-fa-number";

describe("formatFaNumber", () => {
  it("matches the legacy Persian number defaults", () => {
    for (const value of [0, 1, -12, 1234567.89, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(formatFaNumber(value)).toBe(value.toLocaleString("fa-IR"));
    }
  });

  it("preserves caller-selected precision and formatting options", () => {
    const options: Intl.NumberFormatOptions = { maximumFractionDigits: 1, minimumFractionDigits: 1 };
    for (const value of [0, 999.96, -4.25]) {
      expect(formatFaNumber(value, { options })).toBe(value.toLocaleString("fa-IR", options));
    }
  });

  it("ignores unrelated cyclic properties just like Intl.NumberFormat", () => {
    const options = { maximumFractionDigits: 0 } as Intl.NumberFormatOptions & { metadata?: unknown };
    options.metadata = options;
    expect(formatFaNumber(1234.56, { options })).toBe(
      new Intl.NumberFormat("fa-IR", options).format(1234.56)
    );
  });
});
