import { createNavigationMarkerMotion } from "@/sos/navigation-marker-motion";
import type { GeoJSONSource, Map as MapLibreMap, Marker, AddLayerObject } from "maplibre-gl";
import type { OverlayStyle, OverlayMapState, OverlayOp } from "@/map/overlay-sync";

/** A small imperative boundary. No networking, auth or Vue state belongs here. */
export function overlayState(map: MapLibreMap): OverlayMapState {
  return { styleLoaded: !!map.isStyleLoaded(), hasSource: id => !!map.getSource(id), hasLayer: id => !!map.getLayer(id) };
}
export function applyOverlayOperations(map: MapLibreMap, operations: readonly OverlayOp[]): void {
  for (const op of operations) {
    switch (op.op) {
      case "addSource": map.addSource(op.id, { type: "geojson", data: op.data } as Parameters<MapLibreMap["addSource"]>[1]); break;
      case "setData": (map.getSource(op.id) as GeoJSONSource | undefined)?.setData(op.data as Parameters<GeoJSONSource["setData"]>[0]); break;
      case "addLayer": map.addLayer(op.layer as AddLayerObject, op.beforeId); break;
      case "setPaintProperty": for (const [key, value] of Object.entries(op.paint)) (map.setPaintProperty.bind(map) as (id: string, key: string, value: unknown) => void)(op.id, key, value); break;
      case "removeLayer": map.removeLayer(op.id); break;
      case "removeSource": map.removeSource(op.id); break;
    }
  }
}

/** Markers are keyed, updated in place, and removed before replacing a map. */
export function createMarkerRegistry() {
  const markers = new Map<string, Marker>();
  let map: MapLibreMap | null = null;
  let Constructor: typeof Marker | null = null;
  let ownMotion: ReturnType<typeof createNavigationMarkerMotion> | null = null;
  function clear(): void { ownMotion?.reset(); for (const marker of markers.values()) marker.remove(); markers.clear(); }
  function attach(next: MapLibreMap, marker: typeof Marker): void {
    if (next !== map) clear();
    map = next; Constructor = marker;
  }
  function sync(points: readonly { id: string; lat: number; lon: number; label: string; kind: string; activate?: () => void; smooth?: boolean; freshFix?: boolean }[]): void {
    const ids = new Set(points.map(point => point.id));
    for (const [id, marker] of markers) if (!ids.has(id)) { if (id === "own") ownMotion?.reset(); marker.remove(); markers.delete(id); }
    if (!map || !Constructor) return;
    for (const point of points) {
      let marker = markers.get(point.id);
      if (!marker) {
        const element = document.createElement(point.activate ? "button" : "div");
        if (element instanceof HTMLButtonElement) element.type = "button";
        else element.setAttribute("role", "img");
        element.className = "v2-map-marker";
        const icon = document.createElement("span");
        icon.className = "v2-map-marker__symbol"; icon.setAttribute("aria-hidden", "true");
        const caption = document.createElement("span"); caption.className = "v2-map-marker__caption";
        element.append(icon, caption);
        marker = new Constructor({ element, anchor: "center" }).setLngLat([point.lon, point.lat]).addTo(map);
        markers.set(point.id, marker);
      }
      const element = marker.getElement() as HTMLButtonElement;
      element.dataset.kind = point.kind;
      element.setAttribute("aria-label", point.label); element.title = point.label;
      element.lastElementChild!.textContent = point.label;
      element.onclick = point.activate ? event => { event.stopPropagation(); point.activate!(); } : null;
      element.tabIndex = point.activate ? 0 : -1;
      if (point.id === "own" && typeof requestAnimationFrame !== "undefined") {
        ownMotion ??= createNavigationMarkerMotion(pose => markers.get("own")?.setLngLat([pose.lon, pose.lat]));
        ownMotion.move({ lon: point.lon, lat: point.lat, bearing: 0 }, !!point.smooth, !!point.freshFix);
      } else marker.setLngLat([point.lon, point.lat]);
    }
  }
  function focus(id: string): boolean {
    const element = markers.get(id)?.getElement();
    if (!element?.isConnected || element.closest("[inert]") || !element.getClientRects().length) return false;
    element.focus({ preventScroll: true }); return document.activeElement === element;
  }
  return { attach, sync, clear, focus };
}

export const TRIP_SOURCE = "v2-trip-route";
export function tripStyle(primary: string, muted: string): OverlayStyle {
  const source = TRIP_SOURCE;
  return { sources: [{ type: "geojson", id: source, data: { type: "FeatureCollection", features: [] } }], layers: [
    { id: "v2-trip-alternatives", type: "line", source, layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": muted, "line-width": 7, "line-opacity": .6 } },
    { id: "v2-trip-selected", type: "line", source, layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": primary, "line-width": ["case", ["get", "selected"], 5, 0],
        "line-opacity": ["case", ["get", "completed"], .3, 1] } }
  ] };
}
