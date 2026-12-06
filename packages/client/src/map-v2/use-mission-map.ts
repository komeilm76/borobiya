import { computed, onScopeDispose, ref, watch, type Ref } from "vue";
import type { GeoJSONSource, Map as MapLibreMap, MapMouseEvent, MapMovementEvent, Marker } from "maplibre-gl";
import { createMapPointElement, positionMapPointLabels, type MapPointKind } from "@/components/map/map-point";
import { spreadCoincidentPoints } from "@/components/map/coincident-points";
import { centerPinPoint } from "@/map/center-pin";
import { missionMapCamera, missionRouteStop } from "@/sos/mission-map";
import { useMissionRouteGeometry } from "@/sos/mission-route-geometry";
import type { MissionWorkspaceController } from "./use-mission-workspace";

export const MISSION_ROUTE_SOURCE = "v2-mission-route";
const layer = "v2-mission-route-line";
interface FrameRuntime { request: (fn: FrameRequestCallback) => number; cancel: (id: number) => void }
/** The only V2 mission route renderer: no HTTP, socket, GPS or map creation. */
export function useMissionMap(options: { map: Ref<MapLibreMap | null>; marker: Ref<typeof Marker | null>;
  visible: Ref<boolean>; color: Ref<string>; reducedMotion: Ref<boolean>; mission: MissionWorkspaceController },
  runtime: FrameRuntime = { request: fn => requestAnimationFrame(fn), cancel: id => cancelAnimationFrame(id) }) {
  const m = options.mission, snapshot = useMissionRouteGeometry(m.routing.selectedRoute);
  const moving = ref(false), preview = ref<{ lat: number; lon: number } | null>(null);
  const visible = computed(() => options.visible.value && !!m.authorizedId.value && !!m.routing.target.value);
  const markers = new Map<string, Marker>();
  let attached: MapLibreMap | null = null, detach: (() => void) | undefined, frameId: number | null = null;
  const duration = () => options.reducedMotion.value ? 0 : 300;
  function clear(): void {
    for (const marker of markers.values()) marker.remove(); markers.clear();
    try {
      if (attached?.getLayer(layer)) attached.removeLayer(layer);
      if (attached?.getSource(MISSION_ROUTE_SOURCE)) attached.removeSource(MISSION_ROUTE_SOURCE);
    } catch { /* Map/style teardown already removed the owned resources. */ }
  }
  function labels(): void {
    if (attached && visible.value) positionMapPointLabels(attached, [...markers.values()]);
  }
  function queueLabels(): void {
    if (!attached || !visible.value || frameId !== null) return;
    frameId = runtime.request(() => { frameId = null; labels(); });
  }
  function frame(): void {
    const incident = m.routing.target.value?.incident;
    if (!attached || !visible.value || !incident) return;
    m.pause();
    const camera = missionMapCamera(incident, m.routing.from.value, m.routing.via.value, snapshot.value.bounds);
    if (camera.kind === "both") attached.fitBounds(camera.bounds, { padding: { top: 100, right: 80, bottom: 180, left: 80 }, maxZoom: camera.maxZoom, duration: duration() });
    else attached.easeTo({ center: camera.center, zoom: camera.zoom, duration: duration() });
  }
  function paintLine(): void {
    if (!attached || !visible.value || !attached.isStyleLoaded()) return;
    try {
      const source = attached.getSource(MISSION_ROUTE_SOURCE) as GeoJSONSource | undefined;
      if (source) source.setData(snapshot.value.data);
      else attached.addSource(MISSION_ROUTE_SOURCE, { type: "geojson", data: snapshot.value.data });
      if (!attached.getLayer(layer)) attached.addLayer({ id: layer, type: "line", source: MISSION_ROUTE_SOURCE,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": options.color.value, "line-width": 5, "line-opacity": .9 } });
      else attached.setPaintProperty(layer, "line-color", options.color.value);
    } catch { /* A style swap retries on idle. */ }
  }
  function sync(): void {
    const Constructor = options.marker.value, incident = m.routing.target.value?.incident;
    if (!attached || !visible.value || !Constructor || !incident) { clear(); return; }
    const points: { id: string; kind: MapPointKind; point: { lat: number; lon: number }; caption: string; action?: () => void; number?: number }[] = [
      { id: "incident", kind: "sos", point: incident, caption: "حادثه", action: m.openRoute },
      ...m.routing.via.value.map((point, index) => ({ id: `stop-${index}`, kind: "stop" as const, point,
        number: index + 1, caption: `ایستگاه ${(index + 1).toLocaleString("fa-IR")}`, action: () => { m.openRoute(); m.openSection("stops"); } })),
      ...(m.routing.from.value ? [{ id: "origin", kind: "start" as const, point: m.routing.from.value, caption: "مبدأ مسیر" }] : [])
    ];
    const ids = new Set(points.map(point => point.id));
    for (const [id, marker] of markers) if (!ids.has(id)) { marker.remove(); markers.delete(id); }
    for (const point of points) {
      let marker = markers.get(point.id);
      if (!marker) {
        const element = createMapPointElement(point.kind, point.kind === "start" ? "مبدأ محاسبهٔ مسیر؛ نه موقعیت زنده" : "باز کردن برنامهٔ مسیر", {
          caption: point.caption, number: point.number,
          onActivate: point.action ? () => { if (!m.picking.value && visible.value) point.action?.(); } : undefined
        });
        marker = new Constructor({ element, anchor: "center" }).setLngLat([point.point.lon, point.point.lat]).addTo(attached);
        markers.set(point.id, marker);
      } else marker.setLngLat([point.point.lon, point.point.lat]);
      marker.getElement().setAttribute("aria-disabled", String(m.picking.value));
      marker.getElement().classList.toggle("v2-mission-selected-stop", point.id === selectedMarker());
    }
    spreadCoincidentPoints([...markers.values()]); labels(); paintLine();
  }
  function selectedMarker(): string {
    const index = m.routing.order.value[m.routing.step.value];
    return index === 0 ? "origin" : index === m.routing.via.value.length + 1 ? "incident" : `stop-${(index ?? 0) - 1}`;
  }
  function focusStep(index: number): void {
    if (!visible.value || !attached || m.navigation.active.value || !m.routing.selectedRoute.value) return;
    m.routing.selectStep(index);
    const incident = m.routing.target.value!.incident;
    const point = missionRouteStop(incident, m.routing.from.value, m.routing.via.value, m.routing.order.value, index);
    if (point) { sync(); attached.easeTo({ center: [point.lon, point.lat], zoom: 15, duration: duration() }); }
  }
  function confirmCenter(): void { const point = centerPinPoint(attached); if (visible.value && m.picking.value && m.pickMode.value === "center" && point) m.addStop(point.lat, point.lon); }
  function click(event: MapMouseEvent): void {
    if (!visible.value || !m.picking.value || m.pickMode.value !== "direct" || event.originalEvent?.target instanceof Element &&
      event.originalEvent.target.closest(".maplibregl-marker, button, input, .v-overlay")) return;
    m.addStop(event.lngLat.lat, event.lngLat.lng);
  }
  function move(event: MapMovementEvent): void { if (event.originalEvent && options.visible.value) m.pause(); }
  function updatePreview(): void { moving.value = !!attached?.isMoving(); preview.value = centerPinPoint(attached); queueLabels(); }
  watch([options.map, options.marker], ([map]) => {
    if (map !== attached) {
      detach?.(); if (frameId !== null) runtime.cancel(frameId); frameId = null; clear(); attached = map;
      if (map) {
        map.on("click", click); map.on("movestart", move); map.on("move", updatePreview); map.on("moveend", updatePreview); map.on("resize", queueLabels); map.on("idle", paintLine);
        detach = () => { map.off("click", click); map.off("movestart", move); map.off("move", updatePreview); map.off("moveend", updatePreview); map.off("resize", queueLabels); map.off("idle", paintLine); };
      }
    }
    sync(); updatePreview(); autoFrame();
  }, { immediate: true, flush: "sync" });
  function autoFrame(): void {
    if (visible.value && !m.navigation.active.value && !m.picking.value && !["team", "status"].includes(m.tool.value ?? "")) frame();
  }
  watch([visible, m.routing.from, m.routing.via, snapshot, m.picking, m.routing.step, options.color], sync, { flush: "sync" });
  // Theme/selection changes only repaint; never steal a user's camera to restyle a line.
  watch([visible, m.routing.from, m.routing.via, snapshot], autoFrame, { flush: "sync" });
  onScopeDispose(() => { detach?.(); if (frameId !== null) runtime.cancel(frameId); frameId = null; clear(); attached = null; });
  return { moving, preview, frame, focusStep, confirmCenter };
}
