import { describe, expect, it } from "vitest";
import { formatFaDateTime, formatFaLocaleDateTime, formatFaTime } from "./format-fa-datetime";

describe("formatFaDateTime", () => {
  it("matches the legacy Persian full date-time defaults", () => {
    const value = "2026-12-15T12:34:56.000Z";
    expect(formatFaDateTime(value)).toBe(new Intl.DateTimeFormat("fa-IR", {}).format(new Date(value)));
    expect(formatFaLocaleDateTime(value)).toBe(new Date(value).toLocaleString("fa-IR"));
  });

  it("matches the legacy Persian time-only defaults and caller-selected ETA style", () => {
    const value = "2026-12-15T12:34:56.000Z";
    expect(formatFaTime(value)).toBe(new Date(value).toLocaleTimeString("fa-IR"));
    const options = { hour: "2-digit", minute: "2-digit", hour12: false } as const;
    expect(formatFaTime(value, { options })).toBe(new Date(value).toLocaleTimeString("fa-IR", options));
  });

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

  it("ignores unrelated cyclic properties but preserves inherited Intl options", () => {
    const value = new Date("2026-12-15T12:34:56.000Z");
    const options = { dateStyle: "medium" } as Intl.DateTimeFormatOptions & { metadata?: unknown };
    options.metadata = options;
    expect(formatFaDateTime(value, { options })).toBe(
      new Intl.DateTimeFormat("fa-IR", options).format(value)
    );

    const inheritedOptions = Object.create({ year: "numeric" }) as Intl.DateTimeFormatOptions;
    expect(formatFaDateTime(value, { options: inheritedOptions })).toBe(
      new Intl.DateTimeFormat("fa-IR", inheritedOptions).format(value)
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
    const fallback = "خارج از بازه";
    const maxDateMilliseconds = 8.64e15;
    expect(formatFaDateTime("not an ISO date")).toBe("—");
    expect(formatFaDateTime(Number.NaN, { fallback: "زمان نامشخص" })).toBe("زمان نامشخص");
    expect(formatFaDateTime(maxDateMilliseconds + 1, { fallback })).toBe(fallback);
    expect(formatFaDateTime(-maxDateMilliseconds - 1, { fallback })).toBe(fallback);
    expect(formatFaDateTime(maxDateMilliseconds)).toBe(
      new Intl.DateTimeFormat("fa-IR", {}).format(new Date(maxDateMilliseconds))
    );
    expect(formatFaDateTime(-maxDateMilliseconds)).toBe(
      new Intl.DateTimeFormat("fa-IR", {}).format(new Date(-maxDateMilliseconds))
    );
    expect(formatFaDateTime(null, { fallback: "" })).toBe("");
  });
});
