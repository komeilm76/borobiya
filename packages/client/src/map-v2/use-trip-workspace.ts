import { computed, nextTick, onScopeDispose, ref, watch, type Ref, type ShallowRef } from "vue";
import type { Map as MapLibreMap, MapMouseEvent, MapMovementEvent, Marker } from "maplibre-gl";
import type { GeocodeResult } from "@shared/index";
import { useOwnMapPosition } from "@/composables/use-own-map-position";
import { usePointRoute } from "@/composables/use-point-route";
import { useReversePlace } from "@/composables/use-reverse-place";
import { usePlaceSearch } from "@/composables/use-place-search";
import { useReducedMotion } from "@/composables/useMotion";
import { groupSearchResults, nextClusterZoom, resultExtent } from "@/map/search-result-markers";
import { placeSearchArea } from "@/map/place-search-area";
import { centerPinPoint } from "@/map/center-pin";
import { mapTripSession } from "@/map/trip-session";
import { pointRouteExtent, pointRouteFeatures, advanceRouteProgress, pointRouteOverviewPadding } from "@/map/point-route-preview";
import { planOverlaySync, planOverlayRemoval, type OverlayCollection } from "@/map/overlay-sync";
import { decodeRoutePolyline } from "@/sos/route-preview";
import { navigationCameraOffset, navigationFollowZoom } from "@/sos/navigation-follow";
import { NAVIGATION_MOTION_MS, navigationMotionEase } from "@/sos/navigation-marker-motion";
import { createNavigationAlert } from "@/map/navigation-alert";
import { accountSessionKey } from "@/composables/device-identity";
import { useTripForeground } from "./use-trip-foreground";
import { attachTripHold } from "./trip-hold";
import { palettes } from "@/styles/tokens";
import { useSavedPlaces } from "./use-saved-places";
import { validPoint, type SavedPlace } from "./saved-places";
import { applyOverlayOperations, createMarkerRegistry, overlayState, tripStyle } from "./map-overlays";
import type { useWorkspace } from "./use-workspace";

export function useTripWorkspace(options: {
  owner: Ref<string | null>; token: Ref<string | null>; map: ShallowRef<MapLibreMap | null>;
  workspace: ReturnType<typeof useWorkspace>; dark: Ref<boolean>;
  onSearchSelect?: (place: GeocodeResult) => void;
}) {
  const { map, workspace, owner } = options;
  const sessionKey = computed(() => accountSessionKey(owner.value, options.token.value));
  const reduced = useReducedMotion();
  const own = useOwnMapPosition(owner);
  const reverse = useReversePlace();
  const originReverse = useReversePlace();
  const follow = ref(true);
  const alert = createNavigationAlert();
  const arrivalOpen = ref(false);
  const journey = usePointRoute(owner, own.position, own.error, reverse, camera => {
    const instance = map.value;
    if (!follow.value || !instance) return;
    const canvas = instance.getContainer().getBoundingClientRect();
    const panel = document.querySelector(".v2-trip-guidance")?.getBoundingClientRect();
    const middle = canvas.left + canvas.width / 2;
    const covered = panel && panel.left <= middle && panel.right >= middle;
    const bottom = covered ? Math.max(100, canvas.bottom - panel.top + 16) : 100;
    const pitch = Math.min(camera.pitch, instance.getMaxPitch());
    const offset = navigationCameraOffset(journey.profile.value, canvas.height, 90, bottom);
    const zoom = navigationFollowZoom(journey.profile.value, camera.center[1], canvas.height, 90, bottom,
      instance.getMinZoom(), instance.getMaxZoom(), pitch);
    instance.easeTo({ ...camera, duration: reduced.value ? 0 : NAVIGATION_MOTION_MS, easing: navigationMotionEase, offset, zoom, pitch });
  }, undefined, () => map.value?.easeTo({ pitch: 0, bearing: 0, duration: reduced.value ? 0 : 240 }), () => alert.play());
  const saved = useSavedPlaces(owner);
  const step = ref<"origin" | "destination">("origin");
  const origin = ref<{ lat: number; lon: number } | null>(null);
  const editingOrigin = ref(false);
  const direct = ref(false);
  const moving = ref(false);
  const pickAnchor = ref<{ x: number; y: number } | null>(null);
  const center = ref<{ lat: number; lon: number } | null>(null);
  const error = ref<string | null>(null);
  const searchOpen = ref(false);
  const search = usePlaceSearch({ area: scope => {
    const instance = map.value;
    if (!instance) return null;
    const library = instance.getMaxBounds() ?? instance.getBounds();
    return placeSearchArea(library, scope === "library" ? library : instance.getBounds());
  } });
  const picking = computed(() => workspace.mode.value === "trips" && !workspace.missionActive.value &&
    !journey.navigating.value && (!journey.point.value || editingOrigin.value));
  const pickingOrigin = computed(() => editingOrigin.value || step.value === "origin");
  const markers = createMarkerRegistry();
  const results = createMarkerRegistry();
  const showResults = ref(false);
  const nearby = ref<GeocodeResult[]>([]);
  function paintResults(): void {
    const instance = map.value;
    if (!instance) return;
    const hits = showResults.value && (workspace.mode.value === "trips" || workspace.mode.value === "missions") ? search.mapResults.value : [];
    results.sync(groupSearchResults(hits, place => instance.project([place.lon, place.lat])).map(group => {
      const place = group[0]!;
      return { id: group.map(hit => hit.placeId).join("|"), lat: place.lat, lon: place.lon, kind: "search",
        label: group.length === 1 ? place.name : `${group.length.toLocaleString("fa-IR")} مکان نزدیک`,
        activate: () => {
          if (group.length === 1) { if (options.onSearchSelect) options.onSearchSelect(place); else if (search.select(place)) select(place, place); }
          else {
            const zoom = nextClusterZoom(instance.getZoom(), instance.getMaxZoom());
            if (zoom !== null) instance.easeTo({ center: [place.lon, place.lat], zoom, duration: reduced.value ? 0 : 240 });
            else nearby.value = group;
          }
        } };
    }));
  }
  function showAllResults(): void {
    if (!search.showOnMap()) return;
    showResults.value = true; searchOpen.value = false;
    const extent = resultExtent(search.mapResults.value);
    if (extent) map.value?.fitBounds(extent, { padding: 100, maxZoom: 16, duration: reduced.value ? 0 : 240 });
    paintResults();
  }
  let completed = 0;
  let fitPending = false;
  let disposed = false;
  let focusOnFix = false, foregroundVersion = 0;
  const foregroundMessage = "راهبری و نمایش موقعیت در پس‌زمینه متوقف شد؛ برای ادامه دوباره شروع کنید.";
  const canUseGps = useTripForeground(() => {
    foregroundVersion++;
    const guiding = journey.navigating.value;
    if (!guiding && !own.active.value) return;
    own.stop(); follow.value = false; focusOnFix = false;
    if (guiding) journey.editNavigation();
    own.error.value = foregroundMessage;
    paint();
  });
  const palette = computed(() => ({ primary: palettes[options.dark.value ? "dark" : "light"].primary, muted: palettes[options.dark.value ? "dark" : "light"].muted }));
  const style = computed(() => tripStyle(palette.value.primary, palette.value.muted));
  const geometries = computed(() => journey.routes.value.map(route => {
    try { return decodeRoutePolyline(route.polyline); } catch { return []; }
  }));
  function paint(freshFix = false): void {
    const instance = map.value;
    if (!instance) return;
    const visible = workspace.mode.value === "trips" && !workspace.missionActive.value;
    const active = visible && !!journey.point.value && journey.routesVisible.value &&
      !journey.navigationPending.value && !journey.replanning.value && !journey.rerouteWaitingForFix.value;
    if (instance.isStyleLoaded()) {
      const data: OverlayCollection = { type: "FeatureCollection", features: active
        ? pointRouteFeatures(geometries.value, journey.index.value, journey.navigating.value, completed).map(feature => ({ ...feature,
          geometry: { ...feature.geometry, coordinates: feature.geometry.coordinates.map(point => [point[0], point[1]] as [number, number]) } })) : [] };
      applyOverlayOperations(instance, active ? planOverlaySync(overlayState(instance), style.value, () => data)
        : planOverlayRemoval(overlayState(instance), style.value));
    }
    const fix = own.position.value;
    const start = journey.manualOrigin.value ?? journey.plannedFrom.value ?? origin.value;
    markers.sync([
      ...(fix ? [{ id: "own", ...fix, label: "GPS دستگاه · فقط نمایش محلی", kind: "own", freshFix, smooth: !reduced.value && fix.accuracy !== null && fix.accuracy <= 35 }] : []),
      ...(visible && start ? [{ id: "origin", ...start, label: "مبدأ سفر", kind: "origin" }] : []),
      ...(visible && journey.point.value ? [{ id: "destination", ...journey.point.value, label: journey.title.value, kind: "destination",
        activate: () => { if (journey.navigating.value) journey.editNavigation(); else journey.sheetOpen.value = true; } }] : [])
    ]);
  }
  function fit(): void {
    const instance = map.value;
    if (!instance || workspace.mode.value !== "trips" || journey.navigating.value) return;
    const extent = pointRouteExtent([journey.routePoints.value]);
    if (!extent) return;
    const padding = pointRouteOverviewPadding(instance.getContainer().getBoundingClientRect(),
      document.querySelector(".v2-trip-surface, .v2-route-host")?.getBoundingClientRect() ?? null);
    // Dock and top-left menu remain clear even when the trip panel is collapsed.
    instance.fitBounds(extent, { padding: { ...padding, top: Math.max(90, padding.top), bottom: Math.max(100, padding.bottom) },
      maxZoom: 17, duration: reduced.value ? 0 : 240 });
  }
  function queueFit(): void {
    if (fitPending) return;
    fitPending = true;
    void nextTick(() => { fitPending = false; if (!disposed) fit(); });
  }
  function select(point: { lat: number; lon: number }, place?: GeocodeResult): boolean {
    if (!picking.value || !workspace.canPlan.value || !map.value) return false;
    const lon = point.lon >= -180 && point.lon <= 180 ? point.lon : ((point.lon + 180) % 360 + 360) % 360 - 180;
    const candidate = { lat: point.lat, lon };
    if (!validPoint(candidate) || map.value.getMaxBounds() && !map.value.getMaxBounds()!.contains([lon, point.lat])) {
      error.value = "این نقطه خارج از محدودهٔ نقشه است؛ نقطهٔ دیگری انتخاب کنید."; return false;
    }
    error.value = null;
    if (pickingOrigin.value) {
      if (editingOrigin.value) {
        if (!journey.setManualOrigin(candidate)) return false;
        editingOrigin.value = false;
      } else { origin.value = candidate; step.value = "destination"; }
    } else {
      journey.select(candidate, place);
      if (origin.value) journey.setManualOrigin(origin.value);
      step.value = "origin"; origin.value = null;
    }
    searchOpen.value = false; nearby.value = []; showResults.value = false; paint(); paintResults();
    return true;
  }
  function readPickPoint(): { lat: number; lon: number } | null {
    const instance = map.value;
    if (!instance || instance.isMoving()) return null;
    if (!pickAnchor.value) return centerPinPoint(instance);
    const point = instance.unproject([pickAnchor.value.x, pickAnchor.value.y]);
    const lon = point.lng >= -180 && point.lng <= 180 ? point.lng : ((point.lng + 180) % 360 + 360) % 360 - 180;
    const candidate = { lat: point.lat, lon };
    return validPoint(candidate) && (!instance.getMaxBounds() || instance.getMaxBounds()!.contains([lon, point.lat])) ? candidate : null;
  }
  watch([picking, pickingOrigin, map], async (_value, _previous, onCleanup) => {
    let stopped = false;
    let observer: ResizeObserver | null = null;
    onCleanup(() => { stopped = true; observer?.disconnect(); });
    await nextTick();
    if (stopped) return;
    const panel = document.querySelector(".v2-trip-picker");
    const container = map.value?.getContainer();
    if (!picking.value || !panel || !container) { pickAnchor.value = null; return; }
    const measure = () => {
      const canvas = container.getBoundingClientRect(), card = panel.getBoundingClientRect();
      const middleX = canvas.left + canvas.width / 2;
      const covered = card.left <= middleX && card.right >= middleX;
      const freeBottom = covered ? Math.min(canvas.height, card.top - canvas.top - 24) : canvas.height;
      const freeLeft = card.left - canvas.left, freeRight = canvas.right - card.right;
      pickAnchor.value = covered && freeLeft >= 160 ? { x: freeLeft / 2, y: canvas.height / 2 }
        : covered && freeRight >= 160 ? { x: canvas.width - freeRight / 2, y: canvas.height / 2 }
        : { x: canvas.width / 2, y: Math.max(80, (80 + freeBottom) / 2) };
      center.value = readPickPoint();
    };
    measure();
    if (typeof ResizeObserver !== "undefined") { observer = new ResizeObserver(measure); observer.observe(panel); observer.observe(container); }
  }, { immediate: true, flush: "post" });
  function confirmCenter(): void {
    const point = readPickPoint();
    if (point) select(point);
    else error.value = "نقشه را متوقف کنید و نقطهٔ زیر پین را دوباره تأیید کنید.";
  }
  function useGpsOrigin(): void {
    if (!canUseGps() || !workspace.canPlan.value) return;
    if (!own.position.value) { locate(); error.value = "در انتظار GPS؛ پس از دریافت موقعیت دوباره تأیید کنید."; return; }
    if (journey.point.value) { journey.setManualOrigin(null); editingOrigin.value = false; }
    else { origin.value = null; step.value = "destination"; }
    error.value = null;
  }
  function locate(): void {
    if (!canUseGps()) return;
    const foreground = foregroundVersion;
    follow.value = true;
    if (journey.navigating.value) journey.focus();
    if (!own.active.value) own.start();
    if (!canUseGps() || foreground !== foregroundVersion) return;
    const fix = own.position.value;
    if (fix && !journey.navigating.value) map.value?.easeTo({ center: [fix.lon, fix.lat], zoom: 16, duration: reduced.value ? 0 : 240 });
    else focusOnFix = !journey.navigating.value;
  }
  function clear(): void {
    journey.clear(); own.stop(); mapTripSession.update(false); editingOrigin.value = false;
    origin.value = null; step.value = "origin"; completed = 0; focusOnFix = false; error.value = null; follow.value = true;
    arrivalOpen.value = false; nearby.value = []; showResults.value = false; alert.cancelArrival(); paint(); paintResults();
  }
  const unregister = mapTripSession.register(clear);
  watch([journey.navigating, journey.navigationPending], ([active, pending]) => mapTripSession.update(active || pending), { flush: "sync" });
  watch([workspace.missionActive, () => workspace.assignment.verified], ([mission, verified]) => {
    if (mission || options.workspace.state.value.role === "user" && !verified) clear();
  }, { flush: "sync" });
  watch(sessionKey, (next, previous) => {
    if (next !== previous) { clear(); search.clear(); searchOpen.value = false; saved.error.value = null; }
  }, { flush: "sync" });
  watch(journey.arrived, arrived => { if (arrived) { arrivalOpen.value = true; alert.playArrival(); } });
  watch(own.position, fix => {
    if (fix && focusOnFix) { focusOnFix = false; locate(); }
    completed = advanceRouteProgress(journey.routePoints.value, fix, completed); paint(true);
  });
  watch(reduced, () => paint());
  watch(workspace.mode, mode => { if (mode !== "trips") follow.value = false; showResults.value = false; nearby.value = []; });
  watch(journey.selectedRoute, () => { completed = 0; paint(); queueFit(); });
  watch([journey.routesVisible, journey.point, journey.title, workspace.mode, style, origin, journey.navigationPending, journey.replanning, journey.rerouteWaitingForFix], () => paint());
  watch([() => journey.manualOrigin.value ?? journey.plannedFrom.value, journey.sheetOpen], ([point, open]) => {
    if (point && open) originReverse.select(point.lat, point.lon); else originReverse.close();
  });
  let hold: ReturnType<typeof attachTripHold> | null = null;
  watch([direct, picking, searchOpen, sessionKey], () => hold?.cancel(), { flush: "sync" });
  function onClick(event: MapMouseEvent): void {
    if (hold?.suppressesClick()) return;
    if (event.originalEvent.target instanceof Element && event.originalEvent.target.closest(".maplibregl-marker,.maplibregl-ctrl")) return;
    if (direct.value) select({ lat: event.lngLat.lat, lon: event.lngLat.lng });
  }
  function onMove(event?: MapMovementEvent): void {
    moving.value = !!map.value?.isMoving(); center.value = readPickPoint();
    if (event?.originalEvent) follow.value = false;
  }
  function onMoveEnd(): void { onMove(); search.pruneForViewport(); search.refreshForViewport(); paintResults(); }
  watch([search.mapResults, workspace.mode, showResults], paintResults);
  function restoreStyle(): void { paint(); }
  let detach: (() => void) | null = null;
  function attach(instance: MapLibreMap, MarkerClass: typeof Marker): void {
    detach?.();
    hold = attachTripHold(instance, { enabled: () => picking.value && direct.value && workspace.canPlan.value && !searchOpen.value, select });
    markers.attach(instance, MarkerClass); results.attach(instance, MarkerClass);
    instance.on("click", onClick); instance.on("move", onMove); instance.on("moveend", onMoveEnd);
    instance.on("style.load", restoreStyle);
    const installedHold = hold;
    detach = () => {
      installedHold.dispose();
      instance.off("click", onClick); instance.off("move", onMove); instance.off("moveend", onMoveEnd); instance.off("style.load", restoreStyle);
    };
    onMove(); paint(); paintResults();
  }
  function start(): void {
    if (!canUseGps() || workspace.missionActive.value || !workspace.canPlan.value) return;
    const foreground = foregroundVersion;
    alert.arm(); follow.value = true; focusOnFix = false;
    if (!own.active.value) own.start();
    if (canUseGps() && foreground === foregroundVersion) journey.start();
  }
  function retryGps(): void {
    if (canUseGps() && !disposed && journey.navigating.value && !own.active.value && sessionKey.value) own.start();
  }
  function chooseSaved(place: SavedPlace): void {
    if (select(place)) map.value?.easeTo({ center: [place.lon, place.lat], duration: reduced.value ? 0 : 240 });
  }
  onScopeDispose(() => {
    disposed = true; detach?.(); unregister(); alert.dispose(); markers.clear(); results.clear();
    const instance = map.value;
    if (instance?.isStyleLoaded()) applyOverlayOperations(instance, planOverlayRemoval(overlayState(instance), style.value));
  });
  return { sessionKey, own, journey, reverse, originReverse, step, origin, editingOrigin, direct, moving, center, pickAnchor, error, picking, pickingOrigin,
    searchOpen, search, showResults, showAllResults, nearby, saved, follow, arrivalOpen, confirmCenter, select, useGpsOrigin, locate, clear, attach, paint, fit, start, chooseSaved,
    dismissArrival: () => { arrivalOpen.value = false; alert.cancelArrival(); },
    edit: () => { journey.editNavigation(); queueFit(); },
    retryGps, resume: () => { if (canUseGps()) { follow.value = true; journey.focus(); } } };
}
