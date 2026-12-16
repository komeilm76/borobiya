import { canonicalizeIntlLocale, INTL_FORMATTER_CACHE_LIMIT, IntlFormatterCache } from "./intl-formatter-cache";

export interface FormatFaNumberOptions {
  /** Caller-owned Intl options preserve each label's precision and grouping contract. */
  options?: Intl.NumberFormatOptions;
  locale?: string;
}

const formatterCache = new IntlFormatterCache<Intl.NumberFormat>(INTL_FORMATTER_CACHE_LIMIT - 1);
let defaultPersianFormatter: Intl.NumberFormat | undefined;

function formatterFor(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const normalizedOptions = Object.fromEntries(
    Object.entries(options).sort(([left], [right]) => left.localeCompare(right))
  ) as Intl.NumberFormatOptions;
  const key = JSON.stringify([locale, normalizedOptions]);
  return formatterCache.getOrCreate(key, () => new Intl.NumberFormat(locale, normalizedOptions));
}

/** Format with a cached Persian-first NumberFormat while retaining native Intl defaults. */
export function formatFaNumber(value: number, config: FormatFaNumberOptions = {}): string {
  const locale = config.locale ?? "fa-IR";
  const normalizedLocale = locale === "fa-IR" ? locale : canonicalizeIntlLocale(locale);
  if (normalizedLocale === "fa-IR" && config.options === undefined) {
    defaultPersianFormatter ??= new Intl.NumberFormat("fa-IR");
    return defaultPersianFormatter.format(value);
  }
  return formatterFor(normalizedLocale, config.options ?? {}).format(value);
}
