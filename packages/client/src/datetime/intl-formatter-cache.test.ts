import { describe, expect, it } from "vitest";
import {
  canonicalizeIntlLocale,
  intlOptionsEqual,
  INTL_FORMATTER_CACHE_LIMIT,
  IntlFormatterCache,
  normalizeIntlOptions
} from "./intl-formatter-cache";

describe("IntlFormatterCache", () => {
  it("bounds entries and evicts the least-recently-used formatter", () => {
    const cache = new IntlFormatterCache<string>(2);
    let constructions = 0;
    const create = (value: string) => () => `${value}-${++constructions}`;

    expect(cache.getOrCreate("fa-IR|default", create("fa"))).toBe("fa-1");
    expect(cache.getOrCreate("en-US|default", create("en"))).toBe("en-2");
    expect(cache.getOrCreate("fa-IR|default", create("unused"))).toBe("fa-1");
    expect(cache.getOrCreate("de-DE|default", create("de"))).toBe("de-3");

    expect(cache.size).toBe(2);
    expect(cache.getOrCreate("fa-IR|default", create("unused"))).toBe("fa-1");
    expect(cache.getOrCreate("en-US|default", create("en-again"))).toBe("en-again-4");
    expect(cache.size).toBe(2);
  });

  it("canonicalizes locale identifiers before they become cache keys", () => {
    expect(canonicalizeIntlLocale("en-us")).toBe("en-US");
    expect(canonicalizeIntlLocale("fa-ir-u-ca-persian")).toBe("fa-IR-u-ca-persian");
  });

  it("normalizes equivalent option objects independently of insertion order and undefined values", () => {
    const optionKeys = ["hour", "minute", "second"] as const;
    expect(normalizeIntlOptions({ minute: "2-digit", hour: "numeric", second: undefined }, optionKeys)).toEqual({
      hour: "numeric",
      minute: "2-digit"
    });
    expect(normalizeIntlOptions({ hour: "numeric", minute: "2-digit" }, optionKeys)).toEqual(
      normalizeIntlOptions({ minute: "2-digit", hour: "numeric" }, optionKeys)
    );

    const cyclicOptions: { hour: string; metadata?: unknown } = { hour: "numeric" };
    cyclicOptions.metadata = cyclicOptions;
    expect(normalizeIntlOptions(cyclicOptions, ["hour"])).toEqual({ hour: "numeric" });
  });

  it("compares equivalent recognized options independent of insertion order", () => {
    const optionKeys = ["hour", "minute", "second"];
    expect(intlOptionsEqual(
      { hour: "numeric", minute: "2-digit", second: undefined, metadata: "ignored" },
      { minute: "2-digit", hour: "numeric" },
      optionKeys
    )).toBe(true);
    expect(intlOptionsEqual({ hour: "numeric" }, { hour: "2-digit" }, optionKeys)).toBe(false);
    expect(intlOptionsEqual({ hour: "numeric" }, { hour: "numeric", minute: "2-digit" }, optionKeys)).toBe(false);
  });

  it("uses a conservative default bound and rejects invalid limits", () => {
    expect(new IntlFormatterCache().limit).toBe(INTL_FORMATTER_CACHE_LIMIT);
    expect(INTL_FORMATTER_CACHE_LIMIT).toBe(32);
    expect(() => new IntlFormatterCache(0)).toThrow(RangeError);
    expect(() => new IntlFormatterCache(1.5)).toThrow(RangeError);
  });
});
