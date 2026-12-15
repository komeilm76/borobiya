export interface FormatFaDateTimeOptions {
  /** Intl options are intentionally caller-owned: date-only and local-time labels have different contracts. */
  options?: Intl.DateTimeFormatOptions;
  locale?: string;
  /** Returned for null, invalid strings, and non-finite epoch values. */
  fallback?: string;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();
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
  const normalizedOptions = Object.fromEntries(
    Object.entries(options).sort(([left], [right]) => left.localeCompare(right))
  ) as Intl.DateTimeFormatOptions;
  const key = JSON.stringify([locale, normalizedOptions]);
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, normalizedOptions);
    formatterCache.set(key, formatter);
  }
  return formatter;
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
  return formatterFor(config.locale ?? "fa-IR", config.options ?? {}).format(new Date(timestamp));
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
