import { describe, expect, it } from "vitest";
import { formatFaNumber } from "./format-fa-number";

describe("formatFaNumber", () => {
  it("matches the legacy Persian number defaults with omitted or empty options", () => {
    for (const value of [0, 1, -12, 1234567.89, Number.NaN, Number.POSITIVE_INFINITY]) {
      const expected = value.toLocaleString("fa-IR");
      expect(formatFaNumber(value)).toBe(expected);
      expect(formatFaNumber(value, { options: {} })).toBe(expected);
    }
  });

  it("preserves caller-selected precision and formatting options", () => {
    const options: Intl.NumberFormatOptions = { maximumFractionDigits: 1, minimumFractionDigits: 1 };
    for (const value of [0, 999.96, -4.25]) {
      expect(formatFaNumber(value, { options })).toBe(value.toLocaleString("fa-IR", options));
    }
  });

  it("ignores unrelated cyclic properties but preserves inherited Intl options", () => {
    const options = { maximumFractionDigits: 0 } as Intl.NumberFormatOptions & { metadata?: unknown };
    options.metadata = options;
    expect(formatFaNumber(1234.56, { options })).toBe(
      new Intl.NumberFormat("fa-IR", options).format(1234.56)
    );

    const inheritedOptions = Object.create({ maximumFractionDigits: 0 }) as Intl.NumberFormatOptions;
    expect(formatFaNumber(1234.56, { options: inheritedOptions })).toBe(
      new Intl.NumberFormat("fa-IR", inheritedOptions).format(1234.56)
    );
  });
});
