import {
  canonicalizeIntlLocale,
  intlOptionsEqual,
  INTL_FORMATTER_CACHE_LIMIT,
  IntlFormatterCache,
  normalizeIntlOptions
} from "./intl-formatter-cache";

export interface FormatFaDateTimeOptions {
  /** Intl options are intentionally caller-owned: date-only and local-time labels have different contracts. */
  options?: Intl.DateTimeFormatOptions;
  locale?: string;
  /** Returned for null, invalid strings, and values outside JavaScript's valid Date range. */
  fallback?: string;
}

const DATE_TIME_FORMAT_OPTION_KEYS = [
  "localeMatcher",
  "calendar",
  "numberingSystem",
  "dateStyle",
  "timeStyle",
  "hour12",
  "hourCycle",
  "timeZone",
  "formatMatcher",
  "weekday",
  "era",
  "year",
  "month",
  "day",
  "dayPeriod",
  "hour",
  "minute",
  "second",
  "fractionalSecondDigits",
  "timeZoneName"
] as const;

const formatterCache = new IntlFormatterCache<Intl.DateTimeFormat>(INTL_FORMATTER_CACHE_LIMIT - 3);
const DEFAULT_DATE_OPTIONS: Intl.DateTimeFormatOptions = {};
let defaultDateTimeFormatter: Intl.DateTimeFormat | undefined;
let defaultTimeFormatter: Intl.DateTimeFormat | undefined;
let defaultFullDateTimeFormatter: Intl.DateTimeFormat | undefined;
const DEFAULT_TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  hour: "numeric",
  minute: "numeric",
  second: "numeric"
};
const DEFAULT_FULL_DATE_TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric"
};

function formatterFor(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const normalizedLocale = locale === "fa-IR" ? locale : canonicalizeIntlLocale(locale);
  if (normalizedLocale === "fa-IR") {
    if (options === DEFAULT_DATE_OPTIONS || intlOptionsEqual(options, DEFAULT_DATE_OPTIONS, DATE_TIME_FORMAT_OPTION_KEYS)) {
      defaultDateTimeFormatter ??= new Intl.DateTimeFormat("fa-IR", DEFAULT_DATE_OPTIONS);
      return defaultDateTimeFormatter;
    }
    if (options === DEFAULT_TIME_OPTIONS || intlOptionsEqual(options, DEFAULT_TIME_OPTIONS, DATE_TIME_FORMAT_OPTION_KEYS)) {
      defaultTimeFormatter ??= new Intl.DateTimeFormat("fa-IR", DEFAULT_TIME_OPTIONS);
      return defaultTimeFormatter;
    }
    if (options === DEFAULT_FULL_DATE_TIME_OPTIONS || intlOptionsEqual(options, DEFAULT_FULL_DATE_TIME_OPTIONS, DATE_TIME_FORMAT_OPTION_KEYS)) {
      defaultFullDateTimeFormatter ??= new Intl.DateTimeFormat("fa-IR", DEFAULT_FULL_DATE_TIME_OPTIONS);
      return defaultFullDateTimeFormatter;
    }
  }
  const normalizedOptions = normalizeIntlOptions(options, DATE_TIME_FORMAT_OPTION_KEYS);
  const key = JSON.stringify([normalizedLocale, normalizedOptions]);
  return formatterCache.getOrCreate(key, () => new Intl.DateTimeFormat(normalizedLocale, normalizedOptions));
}

/** Format an instant with a cached Persian-first Intl formatter and explicit invalid-data fallback. */
export function formatFaDateTime(
  value: string | number | Date | null | undefined,
  config: FormatFaDateTimeOptions = {}
): string {
  const fallback = config.fallback ?? "—";
  const timestamp = value instanceof Date
    ? value.getTime()
    : typeof value === "number"
      ? value
      : typeof value === "string"
        ? Date.parse(value)
        : Number.NaN;
  if (!Number.isFinite(timestamp)) return fallback;
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return fallback;
  return formatterFor(config.locale ?? "fa-IR", config.options ?? DEFAULT_DATE_OPTIONS).format(date);
}

/** Format only a time, preserving Date#toLocaleTimeString defaults via the shared formatter cache. */
export function formatFaTime(
  value: string | number | Date | null | undefined,
  config: FormatFaDateTimeOptions = {}
): string {
  return formatFaDateTime(value, {
    ...config,
    options: config.options ?? DEFAULT_TIME_OPTIONS
  });
}

/** Mirror Date#toLocaleString's full date/time defaults, backed by the shared formatter cache. */
export function formatFaLocaleDateTime(
  value: string | number | Date | null | undefined,
  config: FormatFaDateTimeOptions = {}
): string {
  return formatFaDateTime(value, {
    ...config,
    options: config.options ?? DEFAULT_FULL_DATE_TIME_OPTIONS
  });
}
