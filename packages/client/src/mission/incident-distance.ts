import { haversineMetres } from "@/geo/distance";

type Position = { lat: number; lon: number };

/** Approximate great-circle distance, NOT remaining road distance or verified route progress.
 * Caller must supply a current, non-stale fix; a saved route origin is not suitable. */
export function incidentDistanceMetres(fix: Position | null, incident: Position | null): number | null {
  if (!fix || !incident || [fix.lat, fix.lon, incident.lat, incident.lon].some((n) => !Number.isFinite(n)) ||
      Math.abs(fix.lat) > 90 || Math.abs(incident.lat) > 90 ||
      Math.abs(fix.lon) > 180 || Math.abs(incident.lon) > 180) return null;
  return haversineMetres(fix, incident);
}
