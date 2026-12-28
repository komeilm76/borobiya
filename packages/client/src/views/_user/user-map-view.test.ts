import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileStyle, parse } from "vue/compiler-sfc";

/**
 * The view's wiring rules, pinned by reading the component source.
 *
 * This workspace does not mount Vue components in tests (no jsdom, no `@vue/test-utils`) and cannot run
 * maplibre at all, so the ordering decisions that only exist inside a `.vue` file would otherwise be
 * unprotected. They are worth pinning because they are exactly the kind a later edit breaks quietly: a
 * swapped paint order leaves the history line on top of the live markers, and a camera call added to a
 * peer watcher makes the map lurch every few seconds.
 */
const view = readFileSync(new URL("./UserMapView.vue", import.meta.url), "utf8");
const panel = readFileSync(new URL("../../components/map/LiveCompanionPanel.vue", import.meta.url), "utf8");
const canvas = readFileSync(new URL("../../components/map/MapCanvas.vue", import.meta.url), "utf8");

function body(name: string): string {
  const start = view.indexOf(`function ${name}(`);
  expect(start, `UserMapView.vue should define ${name}`).toBeGreaterThan(-1);
  const next = view.indexOf("\nfunction ", start + 1);
  return view.slice(start, next === -1 ? view.length : next);
}

describe("UserMapView live overlay", () => {
  it("keeps saved trips in the rebuilt trip-picker flow", () => {
    const picker = readFileSync(new URL("../../components/map/TripPointPickerSheet.vue", import.meta.url), "utf8");
    expect(view).toContain("<TripPointPickerSheet");
    expect(view).toContain("@select-trip=\"chooseSavedTrip\"");
    expect(picker).toContain("savedTrips.slice(0, 2)");
    expect(picker).toContain("@click=\"showAllTrips\"");
    expect(picker).toContain('transitionPickerState("all-trips", true');
    expect(picker).toContain("emit(\"saved-trips-active\", true)");
    expect(view).toContain("@saved-trips-active=");
  });

  it("formats repeated route ETA updates through the shared time formatter", () => {
    expect(view).toContain('formatFaTime(Date.now() + durationSec * 1000, { options: { hour: "2-digit", minute: "2-digit", hour12: false } })');
    expect(view).not.toContain('toLocaleTimeString("fa-IR"');
  });

  it("passes the authenticated profile to private history playback without mounting Vue", () => {
    expect(view).toMatch(/useHistoryPlayback\(\{[\s\S]*?ownerId: computed\(\(\) => auth\.user\?\.id \?\? null\)/);
  });

  it("does not restart history or lose the selected grant/cursor on same-session bearer renewal", () => {
    expect(view).toContain('shareSessionKey(auth.user?.id ?? null, auth.accessToken)');
    expect(view).toMatch(/watch\(\s*mapPlaybackSession,\s*\(next, previous\) => \{/);
    expect(view).toContain('if (next === previous) return;');
    expect(view).toContain('if (!next) playback.points.value = [];');
    expect(view).toContain('else void playback.selectPreset(playback.presetDays.value || 7);');
    expect(view).toContain('{ flush: "sync" }');
    expect(view).toContain('if (mapPlaybackSession.value) void playback.selectPreset(playback.presetDays.value);');
    expect(view).not.toContain('watch(\n  () => auth.accessToken,');
  });
  it("refreshes active place searches when installed coverage replaces fallback bounds", () => {
    expect(canvas).toContain('"coverage-changed": [map: MapLibreMap]');
    expect(canvas).toContain('emit("coverage-changed", instance)');
    expect(view).toContain('@coverage-changed="onMapCoverageChanged"');
    expect(body("onMapCoverageChanged")).toContain('if (map.value !== instance) return;');
    expect(body("onMapCoverageChanged")).toContain('placeSearch.refreshForAreaChange()');
  });

  it("keeps the large MapLibre chunk lazy until MapCanvas mounts while retaining own-position markers", () => {
    // A value import of Marker here makes the route depend on the 1MB+ chunk before mount,
    // defeating MapCanvas's concurrent dynamic import and worker startup.
    expect(view).not.toMatch(/import\s*\{[^}]*\bMarker\b[^}]*\}\s*from\s*["']maplibre-gl["']/);
    expect(view).toContain('import type { Map as MapLibreMap, MapMovementEvent, Marker } from "maplibre-gl"');
    expect(canvas).toContain('emit("ready", instance, Marker)');
    expect(body("onMapReady")).toContain("markerConstructor = MarkerClass");
    expect(body("syncOwnMarker")).toContain('new markerConstructor(');
  });

  it("does not replace a cleared green route with a green playback line until history is requested", () => {
    expect(body("paintPlayback")).toContain('historySuppressedAfterRouteClear.value');
    expect(view).toContain('if (!next && previous) historySuppressedAfterRouteClear.value = true;');
    expect(body("showTrack")).toContain('historySuppressedAfterRouteClear.value = false');
    expect(body("selectTool")).toContain('selected === "history"');
    expect(body("repaintOverlays")).toContain('historySuppressedAfterRouteClear.value');
  });

  it("restores missing layers on idle without rewriting every existing source on each idle event", () => {
    const restore = body("repaintOverlays");
    expect(restore).toContain("needsOverlayRestore(");
    expect(restore.indexOf("needsOverlayRestore(")).toBeLessThan(restore.indexOf("paintLive()"));
    expect(body("onMapReady")).toContain('instance.on("idle", repaintOverlays)');
  });

  it("paints the live markers before playback, so the layer playback sits under exists", () => {
    const ready = body("onMapReady");
    expect(ready.indexOf("paintLive()")).toBeLessThan(ready.indexOf("paintPlayback()"));
  });

  it("names the live layer as playback's `beforeId` only when maplibre can find it", () => {
    const state = body("playbackMapState");
    expect(state).toContain("getLayer(LIVE_BOTTOM_LAYER_ID)");
    expect(state).toContain("beforeLayerId: LIVE_BOTTOM_LAYER_ID");
  });

  it("keeps every live paint on the shared planner instead of calling maplibre directly", () => {
    expect(body("paintLive")).toContain("planOverlaySync");
    expect(body("paintLive")).not.toMatch(/instance\.(addLayer|addSource|setData)/);
  });

  it("removes both overlays on teardown, so leaving the map leaves nothing behind", () => {
    const teardown = view.slice(view.indexOf("onBeforeUnmount("));
    expect(teardown).toContain("planPlaybackRemoval");
    expect(teardown).toContain("planOverlayRemoval");
  });

  it("never moves the camera for a peer; only explicit selection, cluster drill-in, track framing and private GPS guidance move it", () => {
    expect(view.match(/instance\.(fitBounds|easeTo|flyTo)\(/g)).toHaveLength(11);
    expect(body("activateResultCluster")).toContain("instance.easeTo(");
    expect(view).toContain('if (!instance || mode.value !== "history" || journey.point.value || track.length === 0');
    expect(body("showAllSearchResults")).toContain("instance.fitBounds(");
    expect(body("frameCamera")).toContain("fitBounds");
    expect(body("frameCamera")).toContain("userControlledCamera.value");
    expect(body("paintLive")).not.toMatch(/fitBounds|easeTo|flyTo/);
    expect(body("attachHold")).toContain('instance.easeTo({ center: [location.lng, location.lat], duration: 450 }');
    expect(body("selectCompanion")).toContain("instance.flyTo(");
    expect(body("selectPlace")).toContain("placeSearch.select(place)");
    expect(body("selectPlace")).toContain("bounds.contains([place.lon, place.lat])");
    expect(body("selectPlace")).not.toContain("placeSearch.clear()");
    expect(body("selectPlace")).toContain("placeSearch.select(place)");
    expect(body("selectPlace")).toContain("instance.flyTo(");
    expect(body("selectPlace")).toContain("fromMap ? instance.getZoom() : Math.min(16, instance.getMaxZoom())");
  });

  it("pins the selected POI on the map and removes it when selection/search ends", () => {
    const marker = body("syncSelectedPlaceMarker");
    expect(view).toContain("placeSearch.selectedPlaceId.value");
    expect(view).toContain("placeSearch.results.value.find(");
    expect(marker).toContain("const place = journey.navigating.value ? null : isSelectedSearchDestination.value ? null : selectedSearchPlace.value");
    expect(marker).toContain("selectedPlaceMarker?.remove()");
    expect(marker).toContain("new markerConstructor(");
    expect(marker).toContain("setLngLat([place.lon, place.lat]).addTo(instance)");
    expect(marker).toContain("else selectedPlaceMarker.setLngLat([place.lon, place.lat])");
    expect(marker).toContain('setAttribute("aria-label",');
    expect(marker).toContain('label.textContent = place.name');
    expect(marker).not.toContain('setAttribute("title", place.name)');
    expect(view).toContain('watch(() => placeSearch.selectedPlaceId.value, () => {');
    expect(view).toContain('syncSelectedPlaceMarker();');
    expect(body("selectPlace")).toContain("placeSearch.select(place)");
    expect(body("onMapReady")).toContain("syncSelectedPlaceMarker()");
    expect(view.slice(view.indexOf("onBeforeUnmount("))).toContain("selectedPlaceMarker?.remove()");
    expect(view).not.toMatch(/import\s*\{[^}]*\bMarker\b[^}]*\}\s*from\s*["']maplibre-gl["']/);
  });

  it("renders search results and an explicit return-to-track action without mounting the map", () => {
    const search = readFileSync(new URL("../../components/map/PlaceSearchPanel.vue", import.meta.url), "utf8");
    const picker = readFileSync(new URL("../../components/map/TripPointPickerSheet.vue", import.meta.url), "utf8");
    expect(picker).toContain('<PlaceSearchPanel class="trip-picker__search-panel"');
    expect(view).toContain('@focus-result="selectPlace"');
    expect(view).not.toContain("chooseTripSearchResult");
    expect(search).toContain('distanceLabel(place)');
    expect(search).toContain('haversineMetres(origin, { lat: place.lat, lon: place.lon })');
    expect(view).toContain('usePlaceSearch({');
    expect(view).toContain('const library = map.value?.getMaxBounds() ?? map.value?.getBounds() ?? null'); // Unbounded mission map remains searchable.
    expect(view).toContain('placeSearchArea(library, scope === "viewport" ? map.value?.getBounds() ?? null : library)');
    expect(view).toContain('@return-to-track="showTrack"');
    expect(view).toContain("placeSearch.setScope(placeSearch.scope.value === 'viewport' ? 'library' : 'viewport')");
    expect(view).toContain(':aria-pressed="placeSearch.scope.value === \'viewport\'"');
    expect(search).toContain(':aria-pressed="api.selectedPlaceId.value === place.placeId"');
    expect(search).not.toContain('<v-switch');
    expect(search).toContain('v-for="place in api.results.value"');
    expect(search).toContain("$emit('select', place)");
    expect(search).toContain("api.failed.value");
    expect(search).toContain("api.diagnostic.value");
    expect(search).toContain('aria-label="گزارش خطای جست‌وجو"');
    expect(search).toContain("user-select: text");
    expect(search).toContain("navigator.clipboard.writeText(report)");
    expect(search).toContain("متن بالا را لمس طولانی کنید");
    expect(search).toContain("api.searched.value");
    expect(search).toContain("api.run(api.mapActive.value)");
  });

  it("offers return-to-track after a real map drag, wheel, keyboard move or zoom-control press", () => {
    const move = body("onMapMoveEnd");
    expect(body("markUserCameraMove")).toContain("if (event.originalEvent) {");
    expect(body("markUserCameraMove")).toContain("userControlledCamera.value = true;");
    expect(body("onMapReady")).toContain('instance.on("movestart", markUserCameraMove)');
    expect(view.slice(view.indexOf("onBeforeUnmount("))).toContain('instance.off("movestart", markUserCameraMove)');
    expect(move).toContain("markUserCameraMove(event)");
    expect(move).toContain("placeSearch.refreshForViewport(followViewport)");
    expect(move.indexOf("markUserCameraMove(event)")).toBeLessThan(move.indexOf("placeSearch.refreshForViewport(followViewport)"));
    expect(body("frameCamera")).toContain("track.length === 0 || userControlledCamera.value");
    expect(body("showTrack")).toContain("map.value?.stop()");
    expect(body("showTrack")).toContain("userControlledCamera.value = false");
    expect(body("showTrack").indexOf("map.value?.stop()")).toBeLessThan(
      body("showTrack").indexOf("userControlledCamera.value = false")
    );
    expect(body("showTrack")).toContain("frameCamera()");
    expect(view).toContain(':show-return-to-track="userControlledCamera && playback.frames.value.length > 0"');
  });

  it("refits history after geometry or viewport changes and when MapLibre replaces the map", () => {
    const camera = body("frameCamera");
    expect(camera).toContain("historyCameraKey(");
    expect(camera).toContain("playback.boundsForMap.value");
    expect(camera).toContain("instance.getCanvas()");
    expect(body("onMapReady")).toMatch(/if \(map\.value !== instance\) \{\s*fittedFor = null;/);
    expect(body("onMapReady")).toMatch(/if \(map\.value !== instance\) \{[\s\S]*?userControlledCamera\.value = false;/);
  });

  it("updates visible-bbox results on map moveend but preserves the list after selecting a POI", () => {
    expect(body("onMapReady")).toContain('instance.on("moveend", onMapMoveEnd)');
    expect(view.slice(view.indexOf("onBeforeUnmount("))).toContain('instance.off("moveend", onMapMoveEnd)');
    const moveEnd = body("onMapMoveEnd");
    expect(moveEnd).toContain('event.placeSearchSelection === true');
    expect(moveEnd).toContain('placeSearch.pruneForViewport(showAllResultsOnMap.value, false)');
    expect(moveEnd).toContain('placeSearch.pruneForViewport(followViewport)');
    expect(moveEnd).toContain('placeSearch.refreshForViewport(followViewport)');
    expect(moveEnd.indexOf('placeSearch.pruneForViewport(followViewport)')).toBeLessThan(
      moveEnd.indexOf('placeSearch.refreshForViewport(followViewport)'));
    expect(body("selectPlace")).toContain('{ placeSearchSelection: true }');
    expect(body("selectPlace")).not.toContain('placeSearch.clear()');
  });

  it("styles place search as a compact broadcast card with distinct selected and focus states", () => {
    const search = readFileSync(new URL("../../components/map/PlaceSearchPanel.vue", import.meta.url), "utf8");
    const broadcast = readFileSync(new URL("../../components/sharing/LiveBroadcastBar.vue", import.meta.url), "utf8");
    for (const part of ["__indicator", "__copy", "__headline", "__detail"]) {
      expect(search).toContain(`place-search${part}`);
      expect(broadcast).toContain(`broadcast-bar${part}`);
    }
    expect(search).toContain("place-search__actions");
    expect(broadcast).not.toContain("broadcast-bar__actions");
    expect(search).toContain(":elevation=\"compact ? 0 : 2\"");
    expect(search).toContain("'bb-floating-card': !compact"); // The inset trip-search wrapper has no overlay shadow.
    const { descriptor } = parse(search);
    const css = compileStyle({ source: descriptor.styles[0]!.content, filename: "PlaceSearchPanel.vue",
      id: "data-v-place-test", scoped: true });
    expect(css.errors).toEqual([]);
    expect(css.code).toContain("container-type: inline-size");
    const compactStyles = css.code.match(/\.place-search--compact\[data-v-place-test\]\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(compactStyles).toContain("overflow: visible"); // Keep the nested field outline clear at all four corners.
    expect(compactStyles).toContain("border-radius: var(--bb-radius-card, 24px)");
    expect(css.code).toContain("min-height: 44px");
    expect(css.code).toContain("place-search__result--selected");
    expect(css.code).toContain(".place-search__result[data-v-place-test]:focus-visible");
    expect(css.code).toContain(":root.dark .place-search");
    expect(css.code).toContain("forced-colors: active");
  });

  it("fits tracks without reserving overlay space for panels outside the narrow map", () => {
    const camera = body("frameCamera");
    expect(camera).toContain('window.matchMedia("(max-width: 1023px)").matches');
    expect(camera).toContain("historyCameraPadding(compact, isPhone.value ? window.innerHeight : undefined)");
    expect(body("onMapReady")).toContain('instance.on("resize", onMapResize)');
    const teardown = view.slice(view.indexOf("onBeforeUnmount("));
    expect(teardown).toContain('instance.off("resize", onMapResize)');
  });

  it("keeps MapLibre's compass behavior on the map without +/- and leaves other maps unchanged", () => {
    expect(canvas).toContain('new NavigationControl({');
    expect(canvas).toContain('showZoom: props.showZoom');
    expect(canvas).toContain('showCompass: true');
    expect(canvas).toContain('visualizePitch: true');
    expect(canvas).toContain('showZoom: true');
    expect(view).toContain(':show-zoom="false"');
    const { descriptor } = parse(view);
    const css = compileStyle({ source: descriptor.styles[0]!.content, filename: "UserMapView.vue", id: "data-v-map-test", scoped: true });
    expect(css.errors).toEqual([]);
    expect(css.code).toMatch(/\.user-map-view__canvas\[data-v-map-test\] \.maplibregl-ctrl-top-right\s*\{[^}]*position: fixed;[^}]*right: 1\.25rem;[^}]*inset-block-end:/);
    expect(view).toContain('compass-action');
    expect(canvas).toContain('.map-canvas--action-compass :deep(.maplibregl-ctrl-top-right .maplibregl-ctrl-compass)');
    const compass = css.code.match(/\.user-map-view__canvas\[data-v-map-test\] \.maplibregl-ctrl-top-right\s*\{[^}]*\}/)?.[0];
    expect(compass).toBeDefined();
    expect(compass).not.toContain('transform: translateX(-50%)');
  });

  it("keeps tablet controls on the map instead of over the scrolling side panels", () => {
    expect(view).toContain('width: min(25rem, calc(100% - 2rem));');
    expect(view).toContain('width: min(24rem, calc(100% - 2rem));');
    const start = view.indexOf('/* Tablet map controls must stay on their map');
    const end = view.indexOf('/* Phone map: edge-to-edge', start);
    expect(start).toBeGreaterThan(-1);
    const tablet = view.slice(start, end);
    expect(tablet).toContain('position: fixed; inset: 0; z-index: 1; display: block;');
    expect(tablet).toContain('position: absolute; inset: 0; width: 100%; height: 100%;');
    expect(tablet).toContain('width: min(25rem, calc(50vw - 1.5rem));');
    expect(tablet).toContain('overflow-y: auto; overscroll-behavior: contain;');
    expect(tablet).toContain('inset-block-end: calc(max(1.25rem, env(safe-area-inset-bottom, 0px)) + 14.5rem);');
  });

  it("starts private foreground GPS once when map and owner are ready, and keeps a recenter/retry action", () => {
    expect(view).toContain('useOwnMapPosition(computed(() => auth.user?.id ?? null))');
    expect(view).not.toContain('OwnPositionBar');
    expect(view).not.toContain('id="map-own-panel"');
    expect(view).toContain('watch([map, () => auth.user?.id ?? null]');
    expect(view).toContain('if (!instance || !ownerId || own.active.value || own.error.value) return;');
    expect(view).toContain('startOwnLocation(true)');
    expect(view).toContain('class="user-map-view__recenter"');
    expect(view).toContain('@click="centerOnOwnLocation"');
    expect(view).toContain('aria-live="polite"');
    expect(body("syncOwnMarker")).toContain('new markerConstructor(');
    expect(body("syncOwnMarker")).toContain('ownMarkerMotion.move({ lon: fix.lon, lat: fix.lat,');
    expect(view).toContain('ownMarker?.setLngLat([lon, lat]).setRotation(bearing)');
    expect(body("focusOwnIfRequested")).toContain('centerOnOwnLocation(false)');
    expect(body("centerOnOwnLocation")).toContain('if (!fix)');
    expect(body("centerOnOwnLocation")).toContain('userControlledCamera.value = true');
    expect(body("centerOnOwnLocation")).toContain('closeTool(false)');
    expect(body("centerOnOwnLocation")).toContain('getMaxBounds()');
    expect(body("centerOnOwnLocation")).toContain('bounds.contains([fix.lon, fix.lat])');
    expect(body("focusOwnIfRequested")).toContain('if (automaticFocus && userControlledCamera.value)');
    expect(view).toContain('ownMarker?.remove();');
    expect(view).toContain('own.stop();');
    const automaticGps = view.slice(view.indexOf('watch([map, () => auth.user?.id'), view.indexOf('const reverse ='));
    expect(automaticGps).not.toContain('broadcast.toggle()'); // Private foreground GPS is not a general broadcast.
  });

  it("paints a peer change once, not again via a redundant peer-count watcher", () => {
    expect(view).toContain('watch(() => live.overlay.value, paintLive)');
    expect(view).not.toMatch(/watch\(\(\) => live\.peers\.value\.length, paintLive\)/);
  });

  it("renders the live panel and no longer claims that live positions are missing", () => {
    expect(view).toContain('<LiveCompanionPanel :api="live" :visible="showCompanions"');
    expect(view).not.toContain("هنوز روی این نقشه نمی‌آید");
  });

  it("keeps manual map sharing outside active navigation without mounting the standalone sharing bar", () => {
    expect(view).toMatch(/ownUserId: computed\(\(\) => auth\.user\?\.id \?\? null\)/);
    expect(view).toContain("ensureSession: () => auth.ensureSession()");
    expect(view).not.toContain('class="user-map-view__share"');
    expect(view).not.toContain('@click="broadcast.toggle()"');
    expect(view).not.toContain("<LiveBroadcastBar");
  });
});

describe("hold-to-select destination and map navigation", () => {
  it("lets a hand-picked point replace a selected search destination without starting a hold on marker buttons", () => {
    const hold = body("attachHold");
    expect(hold).toContain('const surface = instance.getCanvas()');
    expect(hold).toContain('surface.addEventListener("pointerdown", down)');
    expect(hold).toContain('surface.removeEventListener("pointerdown", down)');
    expect(hold).not.toContain('canvas.addEventListener("pointerdown", down)');
    expect(hold).toMatch(/placeSearch\.deselect\(\);\s*savedPlacePointerVisible\.value = false;\s*journey\.select\(\{ lat: location\.lat, lon: location\.lng \}\)/);
  });

  it("cancels a pending map hold when another finger lands on a marker or other UI", () => {
    const hold = body("attachHold");
    // The surface-only pointerdown listener intentionally excludes marker buttons.
    // A second touch on one of those buttons must still revoke the first hold.
    expect(hold).toContain('surface.addEventListener("pointerdown", down)');
    expect(hold).toContain('const outsideDown = (event: PointerEvent) => {');
    expect(hold).toContain('if (event.target !== surface) cancelHold();');
    expect(hold).toContain('window.addEventListener("pointerdown", outsideDown)');
    expect(hold).toContain('window.removeEventListener("pointerdown", outsideDown)');
  });

  it("cancels a pending hand-picked point if the camera starts moving or is already animating", () => {
    const hold = body("attachHold");
    expect(hold).toContain('if (journey.navigating.value || instance.isMoving()) return;');
    expect(hold).toContain('instance.on("movestart", cancelHold)');
    expect(hold).toContain('instance.off("movestart", cancelHold)');
    expect(hold.indexOf('instance.on("movestart", cancelHold)'))
      .toBeLessThan(hold.indexOf('return () => {'));
  });

  it("replaces tap-to-address with stationary primary pointer holds on the canvas", () => {
    const ready = body("onMapReady");
    const hold = body("attachHold");
    const teardown = view.slice(view.indexOf("onBeforeUnmount("));
    expect(ready).toContain('detachHold = attachHold(instance)');
    expect(ready).not.toContain('instance.on("click", onMapClick)');
    expect(hold).toContain('createHoldToSelect(');
    expect(hold).toContain('instance.getCanvasContainer()');
    expect(hold).toContain('surface.addEventListener("pointerdown", down)');
    expect(hold).toContain('window.addEventListener("pointercancel", up)');
    expect(hold).toContain('window.addEventListener("blur", cancelHold)');
    expect(hold).toContain('instance.unproject([x - rect.left, y - rect.top])');
    expect(hold).toContain('bounds.contains(location)');
    expect(hold).toContain('journey.select({ lat: location.lat, lon: location.lng })');
    expect(teardown).toContain('detachHold?.(); detachHold = null;');
    expect(view).not.toContain('<ReverseAddressSheet');
  });

  it("paints the remaining route over a subdued completed layer and updates only on reliable GPS progress", () => {
    const paint = body("paintPointRoute");
    const progress = body("updateRouteProgress");
    expect(paint).toContain('id: ROUTE_COMPLETED_LAYER');
    expect(paint).toContain('"line-color": "#82949e", "line-width": 5, "line-opacity": .55');
    expect(paint).toContain('instance.getLayer(ROUTE_LAYER) ? ROUTE_LAYER : undefined');
    expect(paint).toContain('"line-color": "#0d7770", "line-width": 11, "line-opacity": .98');
    expect(paint).toContain('pointRouteFeatures(geometries, journey.index.value, journey.navigating.value, completedRouteMetres)');
    expect(paint).toContain('instance.removeLayer(ROUTE_COMPLETED_LAYER)');
    expect(body("repaintOverlays")).toContain('!!instance.getLayer(ROUTE_COMPLETED_LAYER)');
    expect(progress).toContain('route !== progressRoute');
    expect(progress).toContain('advanceRouteProgress(journey.routePoints.value, own.position.value, completedRouteMetres)');
    expect(progress).toContain('next > completedRouteMetres');
    expect(view).toContain('syncOwnMarker(true); updateRouteProgress(); focusOwnIfRequested()');
    expect(view).toContain('progressRoute = null; completedRouteMetres = 0;');
  });

  it("keeps the selected pin, route and private GPS arrow on the full map", () => {
    expect(body("syncDestinationMarker")).toContain('createMapPointElement("end", "نمایش جزئیات مسیر"');
    expect(body("syncDestinationMarker")).toContain('caption: "مقصد"');
    expect(body("syncRouteOriginMarker")).toContain('caption: journey.manualOrigin.value ? "مبدأ دستی" : "مبدأ"');
    expect(body("syncDestinationMarker")).toContain('aria-controls');
    expect(body("syncRouteOriginMarker")).toContain('مبدأ مسیر انتخابی');
    expect(body("paintPointRoute")).toContain('type: "line"');
    expect(body("repaintOverlays")).toContain('paintPointRoute()');
    expect(body("repaintOverlays")).toContain('pointRouteOverlayNeedsSync(');
    expect(body("repaintOverlays")).toContain('routePaintDeferred ||');
    expect(body("paintPointRoute")).toContain('routePaintDeferred = true');
    expect(body("repaintOverlays")).toContain('!!journey.point.value');
    expect(body("paintPlayback")).toContain('if (mode.value !== "history" || journey.point.value || historySuppressedAfterRouteClear.value)');
    expect(body("syncOwnMarker")).toContain('user-map-view__own-marker--navigating');
    expect(body("syncOwnMarker")).toContain('user-map-view__direction-arrow');
    expect(body("syncOwnMarker")).toContain('navigationArrowBearing(fix, journey.routePoints.value, journey.profile.value)');
    expect(body("syncOwnMarker")).toContain('reliableHeading && wasGuiding && !reducedMotion.value, freshFix');
    expect(view).toContain('watch(() => own.position.value, () => { recenterError.value = null; syncOwnMarker(true);');
    expect(view).toContain('watch(reducedMotion, () => syncOwnMarker())');
    expect(body("syncOwnMarker")).not.toContain('else ownMarker.setLngLat([fix.lon, fix.lat])');
    expect(body("onMapReady")).toContain('ownMarkerMotion.reset()');
    expect(view.slice(view.indexOf('onBeforeUnmount('))).toContain('ownMarkerMotion.reset()');
    expect(view).toMatch(/watch\(\(\) => journey\.selectedRoute\.value, \(\) => \{ syncOwnMarker\(\);/);
    expect(view).toContain('!journey.replanning.value && !journey.rerouteWaitingForFix.value');
    expect(body("syncOwnMarker")).toContain('user-map-view__own-marker--walking');
    expect(view).toContain('user-map-view__own-marker--walking .user-map-view__direction-arrow');
    expect(view).not.toContain('transform: perspective(120px) rotateX(18deg)');
    expect(view).toContain('transform: none;');
    expect(body("startPointNavigation")).toContain('bounds.contains([fix.lon, fix.lat])');
    expect(view).toContain('<PointRouteSheet v-show="mode === \'trips\' && !missionActive" ref="pointSheetRef" :api="journey"');
  });

  it("does not refresh POI searches or leave unrelated POI pins on a GPS-following map", () => {
    expect(body("onMapMoving")).toContain('if (journey.navigating.value) return;');
    expect(body("onMapMoveEnd")).toContain('if (journey.navigating.value) return;');
    expect(body("syncResultMarkers")).toContain('!journey.navigating.value');
    expect(body("syncSelectedPlaceMarker")).toContain('journey.navigating.value ? null');
    expect(view).toContain('placeSearch.pruneForViewport(showAllResultsOnMap.value, false)');
  });

  it("keeps all three mode cameras within offline zoom/pitch limits and visible above route chrome", () => {
    const camera = body("followNavigationCamera");
    expect(camera).toContain('navigationCameraOffset(journey.profile.value');
    expect(camera).toContain('navigationFollowZoom(journey.profile.value');
    expect(camera).toContain('instance.getMinZoom(), instance.getMaxZoom()');
    expect(camera).toContain('Math.min(camera.pitch, instance.getMaxPitch())');
    expect(camera).toContain('instance.easeTo({ ...camera, duration: NAVIGATION_MOTION_MS, easing: navigationMotionEase, offset');
    expect(camera).toContain('map-point-route-sheet');
    expect(view).toContain('watch(() => journey.sheetOpen.value');
    expect(body("onMapResize")).toContain('journey.focus()');
  });

  it("lets the user inspect the map during guidance and explicitly return to following", () => {
    expect(view).toContain("journey.navigating.value && !navigationFollowEnabled ? 'بازگشت به دنبال‌کردن مسیر'");
    expect(view).toContain("journey.navigating.value && !navigationFollowEnabled ? 'mdi-navigation-variant'");
    expect(body("markUserCameraMove")).toContain('navigationFollowEnabled.value = false');
    expect(body("followNavigationCamera")).toContain('if (navigationFollowEnabled.value)');
    expect(body("resumePointFollowing")).toContain('navigationFollowEnabled.value = true');
    expect(body("resumePointFollowing")).toContain('journey.focus()');
    expect(body("centerOnOwnLocation")).toContain('resumePointFollowing()');
    expect(view).toContain('watch(() => journey.navigating.value');
  });

  it("presents selected-point sharing, travel planning and accessible guidance without a guessed speed limit", () => {
    const sheet = readFileSync(new URL("../../components/map/PointRouteSheet.vue", import.meta.url), "utf8");
    const transport = readFileSync(new URL("../../components/map/PointTransportChoicesSheet.vue", import.meta.url), "utf8");
    for (const label of ["زمان تقریبی سفر", "مسافت", "ارسال", "سفر", "شروع سفر", "انتخاب وسیلهٔ دیگر", "انتخاب مسیر دیگر", "حذف مقصد"]) expect(sheet).toContain(label);
    const header = sheet.slice(sheet.indexOf('<header class="point-route__header">'), sheet.indexOf("</header>"));
    expect(header).not.toContain("مقصد انتخاب‌شده");
    expect(transport).toContain("transportOptions");
    expect(sheet).toContain('api.address.value');
    expect(sheet).toContain('useShare()');
    expect(sheet).not.toContain('زمان و مسافت، برآورد آخرین موقعیت GPS هستند');
    expect(sheet).not.toContain('<v-bottom-sheet');
    expect(transport).toContain('aria-pressed');
    expect(sheet).toContain('overflow-y: auto');
    expect(view).toContain('GPS دقیق نیست؛ فاصلهٔ باقیمانده نامشخص است');
    expect(view).toContain('aria-label="حد مجاز نامشخص"');
    expect(view).toContain('backToTravelPlan');
    expect(view).toContain('توقف و پایان سفر');
  });
});

describe("LiveCompanionPanel", () => {
  it("renders and dispatches only — the sentences come from the pure module", () => {
    // If the component could invent an empty state, "nobody shared with you" and "our read failed" would
    // become the same sentence again, which is the bug this phase keeps re-fixing.
    expect(panel).not.toContain("هنوز کسی");
    expect(panel).not.toContain("برقرار");
    expect(panel).toContain("connectionTitle(api.connected.value)");
    expect(panel).toContain("api.status.value.line");
    expect(panel).toContain("ageWords(member.ageMs)");
  });

  it("announces itself politely instead of at every update", () => {
    expect(panel).toContain('role="status"');
    expect(panel).toContain('aria-live="polite"');
  });

  it("offers the retry the status line promises", () => {
    expect(panel).toContain('v-if="api.readFailed.value"');
    expect(panel).toContain("api.refresh()");
    expect(panel).toContain("تازه‌سازی فهرست");
  });

  it("keeps the fresh avatar on the map palette and stale initials legible", () => {
    expect(panel).toContain("liveMarkerColors(theme.isDark)");
    expect(panel).toContain("member.position && !member.stale ? colors.live : '#526b6b'");
    expect(panel).toContain("member.position && !member.stale && theme.isDark ? '#071b1c' : '#fff'");
  });

  it("touches no map or maplibre API", () => {
    expect(panel).not.toMatch(/maplibre|getLayer|fitBounds|addLayer/);
  });
});
