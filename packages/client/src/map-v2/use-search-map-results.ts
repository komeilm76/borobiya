import { onScopeDispose, ref, watch, type Ref } from "vue";
import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import type { GeocodeResult } from "@shared/index";
import { groupSearchResults, nextClusterZoom, resultExtent } from "@/map/search-result-markers";
import { createMarkerRegistry } from "./map-overlays";

/** V2 presentation only: admission/step selection and mission consent belong to the caller. */
export function useSearchMapResults(options: {
  map: Ref<MapLibreMap | null>; places: Ref<GeocodeResult[]>; mode: Ref<string>;
  session: Ref<string | null>; reduced: Ref<boolean>;
  showOnMap: () => boolean; select: (place: GeocodeResult) => void;
  padding?: () => { top: number; bottom: number; left: number; right: number };
}, registry = createMarkerRegistry()) {
  const shown = ref(false), nearby = ref<GeocodeResult[]>([]);
  let disposed = false, revision = 0;
  let returnTo: { kind: "cluster"; id: string } | { kind: "selection" } | null = null;
  const visible = () => !disposed && !!options.session.value && shown.value && (options.mode.value === "trips" || options.mode.value === "missions");
  function close(): void { nearby.value = []; }
  function invalidate(): void { returnTo = null; close(); }
  function paint(): void {
    if (disposed) return;
    const version = ++revision, map = options.map.value;
    const places = visible() && map ? options.places.value : [];
    registry.sync(map ? groupSearchResults(places, place => map.project([place.lon, place.lat])).map(group => {
      const place = group[0]!, id = JSON.stringify(group.map(hit => hit.placeId));
      const current = () => visible() && version === revision && options.map.value === map;
      return { id, lat: place.lat, lon: place.lon, kind: "search",
        label: group.length === 1 ? place.name : `${group.length.toLocaleString("fa-IR")} مکان نزدیک`,
        activate: () => {
          if (!current()) return;
          if (group.length === 1) options.select(place);
          else {
            const zoom = nextClusterZoom(map.getZoom(), map.getMaxZoom());
            if (zoom !== null) map.fitBounds([[place.lon, place.lat], [place.lon, place.lat]], {
              padding: options.padding?.() ?? 100, maxZoom: zoom, linear: true, duration: options.reduced.value ? 0 : 240
            });
            else { returnTo = { kind: "cluster", id }; nearby.value = group; }
          }
        } };
    }) : []);
  }
  function choose(place: GeocodeResult): void {
    // Only the actual current chooser snapshot can activate a result, never a retained button closure.
    if (!visible()) return;
    const current = nearby.value.find(hit => hit.placeId === place.placeId && hit.lat === place.lat && hit.lon === place.lon);
    if (!current) return;
    const session = options.session.value, mode = options.mode.value;
    invalidate(); options.select(current);
    if (!disposed && session === options.session.value && mode === options.mode.value) returnTo = { kind: "selection" };
  }
  function restoreFocus(fallback?: () => boolean): boolean {
    if (disposed || nearby.value.length || !returnTo) return false;
    const ticket = returnTo; returnTo = null;
    if (ticket.kind === "selection") return fallback?.() ?? false;
    return visible() && (registry.focus(ticket.id) || (fallback?.() ?? false));
  }
  function showAll(): boolean {
    if (disposed || !options.session.value || !options.map.value ||
      (options.mode.value !== "trips" && options.mode.value !== "missions") || !options.showOnMap()) return false;
    invalidate(); shown.value = true;
    const extent = resultExtent(options.places.value);
    if (extent) options.map.value.fitBounds(extent, { padding: options.padding?.() ?? 100, maxZoom: 16, duration: options.reduced.value ? 0 : 240 });
    paint(); return true;
  }
  function attach(map: MapLibreMap, marker: typeof Marker): void { if (disposed) return; invalidate(); registry.attach(map, marker); paint(); }
  watch(options.places, () => { invalidate(); paint(); }, { flush: "sync" });
  watch([options.mode, options.session, options.map], () => { shown.value = false; invalidate(); paint(); }, { flush: "sync" });
  watch(shown, () => { if (!shown.value) invalidate(); paint(); }, { flush: "sync" });
  onScopeDispose(() => { disposed = true; revision++; invalidate(); registry.clear(); });
  return { shown, nearby, paint, attach, showAll, choose, close, restoreFocus, discardFocus: () => { returnTo = null; } };
}
