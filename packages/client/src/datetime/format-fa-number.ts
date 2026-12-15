export interface FormatFaNumberOptions {
  /** Caller-owned Intl options preserve each label's precision and grouping contract. */
  options?: Intl.NumberFormatOptions;
  locale?: string;
}

const formatterCache = new Map<string, Intl.NumberFormat>();

function formatterFor(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const normalizedOptions = Object.fromEntries(
    Object.entries(options).sort(([left], [right]) => left.localeCompare(right))
  ) as Intl.NumberFormatOptions;
  const key = JSON.stringify([locale, normalizedOptions]);
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, normalizedOptions);
    formatterCache.set(key, formatter);
  }
  return formatter;
}

/** Format with a cached Persian-first NumberFormat while retaining native Intl defaults. */
export function formatFaNumber(value: number, config: FormatFaNumberOptions = {}): string {
  return formatterFor(config.locale ?? "fa-IR", config.options ?? {}).format(value);
}
