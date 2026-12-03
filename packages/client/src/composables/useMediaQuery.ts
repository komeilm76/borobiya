import { useMediaQuery as useVueUseMediaQuery } from "@vueuse/core";

/**
 * App-wide responsive breakpoints.
 *
 * The project historically used several near-identical cutoffs (599px, 600px,
 * 900px). Keep the names here so new code does not invent another one. Existing
 * domain-specific thresholds (for example the 900px dispatch sheet) stay local
 * to their owners until their behavior is intentionally changed.
 */
export const breakpoints = {
  phone: "(max-width: 599px)",
  compact: "(max-width: 900px)",
  tablet: "(max-width: 1023px)"
} as const;

export function useIsPhone() {
  return useVueUseMediaQuery(breakpoints.phone);
}

export function useIsCompact() {
  return useVueUseMediaQuery(breakpoints.compact);
}

export function useIsTabletOrBelow() {
  return useVueUseMediaQuery(breakpoints.tablet);
}

export function useMediaQuery(query: string) {
  return useVueUseMediaQuery(query);
}
