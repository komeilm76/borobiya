export const INTL_FORMATTER_CACHE_LIMIT = 32;

/** Normalize BCP-47 casing/aliases so equivalent locales share a formatter-cache entry. */
export function canonicalizeIntlLocale(locale: string): string {
  const [canonicalLocale] = Intl.getCanonicalLocales(locale);
  return canonicalLocale ?? locale;
}

/** Make equivalent Intl option objects share a deterministic cache key. */
export function normalizeIntlOptions<T extends object>(
  options: T,
  optionKeys: readonly string[]
): T {
  const entries: [string, unknown][] = [];
  for (const key of optionKeys) {
    const value = (options as Record<string, unknown>)[key];
    if (value !== undefined) entries.push([key, value]);
  }
  entries.sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0);
  return Object.fromEntries(entries) as T;
}

/** Compare option sets without allocating a normalized object or cache-key string. */
export function intlOptionsEqual(left: object, right: object): boolean {
  const leftEntries = Object.entries(left).filter(([, value]) => value !== undefined);
  const rightEntries = Object.entries(right).filter(([, value]) => value !== undefined);
  return leftEntries.length === rightEntries.length && leftEntries.every(([key, value]) =>
    rightEntries.some(([rightKey, rightValue]) => key === rightKey && value === rightValue)
  );
}

/** Small LRU cache for Intl formatter instances, which are comparatively expensive to construct. */
export class IntlFormatterCache<T> {
  readonly #entries = new Map<string, T>();

  constructor(readonly limit = INTL_FORMATTER_CACHE_LIMIT) {
    if (!Number.isSafeInteger(limit) || limit < 1) {
      throw new RangeError("Intl formatter cache limit must be a positive safe integer");
    }
  }

  get size(): number {
    return this.#entries.size;
  }

  getOrCreate(key: string, create: () => T): T {
    if (this.#entries.has(key)) {
      const cached = this.#entries.get(key)!;
      // Refresh recency so hot locale/options combinations survive eviction.
      this.#entries.delete(key);
      this.#entries.set(key, cached);
      return cached;
    }

    const value = create();
    this.#entries.set(key, value);
    if (this.#entries.size > this.limit) {
      const leastRecentlyUsed = this.#entries.keys().next().value;
      if (leastRecentlyUsed !== undefined) this.#entries.delete(leastRecentlyUsed);
    }
    return value;
  }
}
