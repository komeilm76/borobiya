import { describe, expect, it } from "vitest";
import { formatFaDateTime } from "./format-fa-datetime";

describe("formatFaDateTime", () => {
  it("matches Intl Persian formatting for caller-selected date and time styles", () => {
    const value = "2026-12-15T12:34:56.000Z";
    const options = { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" } as const;
    expect(formatFaDateTime(value, { options })).toBe(
      new Intl.DateTimeFormat("fa-IR", options).format(new Date(value))
    );
    expect(formatFaDateTime(new Date(value), { options: { dateStyle: "medium" } })).toBe(
      new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium" }).format(new Date(value))
    );
  });

  it("keeps the Gregorian calendar option available to date pickers", () => {
    const value = new Date("2026-12-15T12:34:56.000Z");
    const options = { year: "numeric", month: "2-digit", day: "2-digit" } as const;
    expect(formatFaDateTime(value, { locale: "fa-IR-u-ca-gregory", options })).toBe(
      new Intl.DateTimeFormat("fa-IR-u-ca-gregory", options).format(value)
    );
  });

  it("uses the requested fallback for invalid input without constructing an invalid date", () => {
    expect(formatFaDateTime("not an ISO date")).toBe("—");
    expect(formatFaDateTime(Number.NaN, { fallback: "زمان نامشخص" })).toBe("زمان نامشخص");
    expect(formatFaDateTime(null, { fallback: "" })).toBe("");
  });
});
