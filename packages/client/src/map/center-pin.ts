import { ref } from "vue";
import type { Map as MapLibreMap } from "maplibre-gl";

export type MapPickMode = "direct" | "center";
export interface PickedMapPoint { lat: number; lon: number }

export const globalPickMode = ref<MapPickMode>("center");

/** Read the point directly beneath a viewport-fixed pin, never a moving camera
 * frame. Normalize MapLibre's wrapped-world longitude before persisting it. */
export function centerPinPoint(map: Pick<MapLibreMap, "getCenter" | "getMaxBounds" | "isMoving"> | null): PickedMapPoint | null {
  if (!map || map.isMoving()) return null;
  const { lat, lng } = map.getCenter();
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng)) return null;
  const lon = lng >= -180 && lng <= 180 ? lng :
    Math.round(((((lng + 180) % 360 + 360) % 360) - 180) * 1_000_000) / 1_000_000;
  const bounds = map.getMaxBounds();
  if (bounds && !bounds.contains([lon, lat])) return null;
  return { lat, lon };
}
