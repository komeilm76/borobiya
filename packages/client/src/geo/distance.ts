/**
 * Shared great-circle distance math and Persian distance formatting.
 *
 * This module is the single implementation behind the former trio of haversine
 * copies (mission incident distance, point-route distance, mission trace legs)
 * and the former pair of distance formatters (route cards vs. admin responder
 * list) whose rounding differed at the 999.5 m boundary. Callers that need
 * input validation keep it at their own boundary (see
 * `incidentDistanceMetres`); the functions here stay pure and total.
 */

export interface LatLon {
  readonly lat: number;
  readonly lon: number;
}

const EARTH_RADIUS_M = 6_371_000;

/**
 * Great-circle distance in metres between two WGS84 points.
 * Assumes finite coordinates; non-finite input yields NaN (as the previous
 * unvalidated copies did) — validate before calling when null-on-invalid
 * semantics are required.
 */
export function haversineMetres(a: LatLon, b: LatLon): number {
  const radians = Math.PI / 180;
  const latDifference = (b.lat - a.lat) * radians;
  const lonDifference = (b.lon - a.lon) * radians;
  const haversine = Math.sin(latDifference / 2) ** 2 +
    Math.cos(a.lat * radians) * Math.cos(b.lat * radians) * Math.sin(lonDifference / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(Math.max(0, haversine))));
}

const persianOneDecimal = new Intl.NumberFormat("fa-IR", {
  minimumFractionDigits: 1, maximumFractionDigits: 1
});

/**
 * Persian distance label. The unit is chosen *after* rounding so 999.6 m reads
 * «۱٫۰ کیلومتر», never «۱٬۰۰۰ متر». Invalid input reads «نامشخص».
 */
export function formatDistanceFa(metres: number): string {
  if (!Number.isFinite(metres) || metres < 0) return "نامشخص";
  const wholeMetres = Math.round(metres);
  if (wholeMetres < 1000) return `${wholeMetres.toLocaleString("fa-IR")} متر`;
  return `${persianOneDecimal.format(metres / 1000)} کیلومتر`;
}
