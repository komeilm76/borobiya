import {
  canonicalizeIntlLocale,
  intlOptionsEqual,
  INTL_FORMATTER_CACHE_LIMIT,
  IntlFormatterCache,
  normalizeIntlOptions
} from "./intl-formatter-cache";

export interface FormatFaNumberOptions {
  /** Caller-owned Intl options preserve each label's precision and grouping contract. */
  options?: Intl.NumberFormatOptions;
  locale?: string;
}

const NUMBER_FORMAT_OPTION_KEYS = [
  "localeMatcher",
  "numberingSystem",
  "style",
  "currency",
  "currencyDisplay",
  "currencySign",
  "unit",
  "unitDisplay",
  "useGrouping",
  "minimumIntegerDigits",
  "minimumFractionDigits",
  "maximumFractionDigits",
  "minimumSignificantDigits",
  "maximumSignificantDigits",
  "roundingPriority",
  "roundingIncrement",
  "roundingMode",
  "trailingZeroDisplay",
  "notation",
  "compactDisplay",
  "signDisplay"
] as const;

const formatterCache = new IntlFormatterCache<Intl.NumberFormat>(INTL_FORMATTER_CACHE_LIMIT - 1);
const DEFAULT_NUMBER_OPTIONS: Intl.NumberFormatOptions = {};
let defaultPersianFormatter: Intl.NumberFormat | undefined;

function formatterFor(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const normalizedOptions = normalizeIntlOptions(options, NUMBER_FORMAT_OPTION_KEYS);
  const key = JSON.stringify([locale, normalizedOptions]);
  return formatterCache.getOrCreate(key, () => new Intl.NumberFormat(locale, normalizedOptions));
}

/** Format with a cached Persian-first NumberFormat while retaining native Intl defaults. */
export function formatFaNumber(value: number, config: FormatFaNumberOptions = {}): string {
  const locale = config.locale ?? "fa-IR";
  const normalizedLocale = locale === "fa-IR" ? locale : canonicalizeIntlLocale(locale);
  if (
    normalizedLocale === "fa-IR" &&
    (config.options === undefined || intlOptionsEqual(config.options, DEFAULT_NUMBER_OPTIONS, NUMBER_FORMAT_OPTION_KEYS))
  ) {
    defaultPersianFormatter ??= new Intl.NumberFormat("fa-IR");
    return defaultPersianFormatter.format(value);
  }
  return formatterFor(normalizedLocale, config.options ?? DEFAULT_NUMBER_OPTIONS).format(value);
}
