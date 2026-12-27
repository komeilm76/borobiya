import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileStyle, parse } from "vue/compiler-sfc";

// Source/style contracts only; project policy forbids mounting .vue components in unit tests.
const view = readFileSync(new URL("./UserMapView.vue", import.meta.url), "utf8");
function body(name: string): string {
  const start = view.indexOf(`function ${name}(`);
  expect(start, name).toBeGreaterThan(-1);
  const nextFunction = view.indexOf("\nfunction ", start + 1);
  const nextConst = view.indexOf("\nconst ", start + 1);
  const next = [nextFunction, nextConst].filter((index) => index >= 0).sort((a, b) => a - b)[0] ?? -1;
  return view.slice(start, next < 0 ? view.length : next);
}

describe("map place search handoff", () => {
  it("uses an embedded Trip search field and keeps the wide-screen widget", () => {
    const point = readFileSync(new URL("../../components/map/PointRouteSheet.vue", import.meta.url), "utf8");
    const choices = readFileSync(new URL("../../components/map/PointRouteChoicesSheet.vue", import.meta.url), "utf8");
    const panel = readFileSync(new URL("../../components/map/PlaceSearchPanel.vue", import.meta.url), "utf8");
    expect(view).toContain('v-show="!isPhone || activeTool === \'search\'"'); // Persistent tablet/desktop widget.
    expect(view).toContain('<PointRouteSheet v-show="mode === \'trips\' && !missionActive" ref="pointSheetRef" :api="journey"');
    expect(view).toContain(':choices-open="routeChoicesOpen || transportChoicesOpen" :picking-origin="originPickerOpen"');
    expect(view).toContain(':show-search="true" :search-term="placeSearch.term.value"');
    expect(view).toContain('@search-update="placeSearch.update" @search-submit="placeSearch.run()"');
    expect(view).toContain('<PointRouteChoicesSheet :api="journey" :open="routeChoicesOpen && mode === \'trips\' && !missionActive" :show-search="false"');
    expect(point).toContain('<PointSearchField v-if="showSearch" class="point-route__search point-route__search--mobile"');
    const field = readFileSync(new URL("../../components/map/PointSearchField.vue", import.meta.url), "utf8");
    expect(field).toContain('prepend-inner-icon="mdi-magnify"');
    expect(panel).toContain('<PointSearchField');
    expect(panel).toContain('ariaLabel="نام مکان یا خیابان"');
    expect(point).not.toContain('class="point-route__search--desktop"'); // No desktop header or magnifier on the route card.
    expect(point).not.toContain('emit(\'search\')');
    const pointRouteUsage = view.slice(view.indexOf("<PointRouteSheet"), view.indexOf("<PointRouteChoicesSheet"));
    expect(pointRouteUsage).not.toContain('@search="openRouteSearch"');
    expect(view).toContain('@search="openRouteSearch"');
    expect(point).toContain("@media (max-width: 599px)");
    expect(field).toContain(`@keydown.enter.prevent=\"$emit('submit')\"`);
    expect(choices).toContain('<v-btn v-if="showSearch" icon="mdi-magnify"');
    expect(view).not.toContain('id="map-tool-search"');
    expect(view).toContain('class="user-map-view__trip-search-panel"');
    expect(view).toContain('@focus="openTripPickerSearch"');
    expect(view).toContain('function openTripPickerSearch(): void {');
    expect(view).toContain('tripPickerSheetExpanded.value = true');
    expect(view).toContain('@show-all="showTripSearchResultsOnMap"');
    expect(view).toContain('searchDistanceOrigin');
    expect(view).toContain('searchDistanceCaption');
    expect(view).not.toContain('map-navigation-search-toggle');
    expect(view).not.toContain('user-map-view__mission-search');
    expect(view).toContain('const wasSearching = activeTool.value === "search";'); // Resize reuses the one search surface.
    expect(view).toContain('if (wasSearching) void nextTick(');
    expect(view.match(/<PlaceSearchPanel\b/g)).toHaveLength(2);
    expect(view).not.toContain('id="map-navigation-search"');
    expect(view).toContain("document.getElementById('map-search-panel')?.focus({ preventScroll: true })");
  });

  it("keeps Trip search inside the responsive picker and exposes explicit result-to-endpoint selection", () => {
    const panel = readFileSync(new URL("../../components/map/PlaceSearchPanel.vue", import.meta.url), "utf8");
    expect(view).not.toContain("trip-sheet-handle");
    expect(view).not.toContain("toggleTripPickerSheet");
    expect(view).not.toContain("TripPickerDrag");
    expect(view).not.toContain("tripPickerDrag");
    expect(view).not.toContain("@pointerdown=\"startTripPickerDrag\"");
    expect(view).not.toContain('user-map-view__trip-sheet-title');
    expect(view).toContain('height: var(--bb-trip-picker-collapsed-height, auto)');
    expect(view).toContain('transition: height .52s cubic-bezier(.22, 1, .36, 1)');
    expect(view).toContain('setTimeout(finishTripPickerSheetTransition, 560)');
    expect(view).not.toContain('MapPointPickerControls');
    expect(view).toContain('class="user-map-view__trip-picker-confirm-button"');
    expect(view.indexOf('class="user-map-view__trip-search-panel"')).toBeLessThan(view.indexOf('class="user-map-view__saved-places"'));
    expect(view).not.toContain('--bb-trip-picker-drag-height');
    expect(view).toContain('@select-for-trip="chooseTripSearchResult"');
    expect(view).toContain('function chooseTripSearchResult(place: GeocodeResult): void');
    expect(view).toContain('if (tripStep.value === "origin") chooseOrigin(point);');
    expect(view).toContain('else applyTripDestination(point);');
    expect(view).toContain('function applyTripDestination(point: PickedMapPoint): void');
    expect(view).toContain('function chooseSavedPlace(sp: { id: string; label: string; lat: number; lon: number }): void');
    expect(view).toContain('if (tripStep.value === "origin") {');
    expect(view).toContain('chooseOrigin({ lat: sp.lat, lon: sp.lon });');
    expect(view).toContain('applyTripDestination({ lat: sp.lat, lon: sp.lon });');
    expect(view).toContain('function chooseSavedTrip(trip: SavedTrip): void');
    expect(view).toContain('journey.setManualOrigin(trip.origin)');
    expect(view).not.toContain('.user-map-view__point-picker--expanded .user-map-view__point-picker-content');
    expect(view).not.toContain('user-map-view__trip-search-close');
    expect(view).toContain('class="user-map-view__trip-search-back"');
    expect(view).toContain('@click="tripPickerSavedTripsActive ? closeTripPickerSavedTrips() : closeTripPickerSearch()"');
    expect(view).toContain("'user-map-view--trip-sheet-fullscreen': tripPickerSheetExpanded && (tripPickerSearchActive || tripPickerSavedTripsActive)");
    expect(view).toContain('.user-map-view--trip-sheet-fullscreen { z-index: 1200; }');
    expect(view).toContain('tripPickerSearchActive.value = true');
    expect(view).toContain('v-show="!tripPickerSavedTripsActive && (!isPhone || !tripPickerSearchActive)"');
    expect(view).toContain('height: 100dvh; max-height: 100dvh; border-radius: 0;');
    expect(view).toContain('tripPickerObserver = new ResizeObserver(update)');
    expect(view).toContain('map.value?.setPadding({ top: 0, right: 0, bottom: nextPadding, left: 0 })');
    expect(view).toContain('bottom: calc(var(--bb-map-trip-picker-height, 21rem) + 4.25rem)');
    expect(panel).toContain('ariaLabel="نام مکان یا خیابان"');
    const field = readFileSync(new URL("../../components/map/PointSearchField.vue", import.meta.url), "utf8");
    expect(field).toContain('variant="outlined"');
    expect(field).toContain('rounded="lg"');
    expect(panel).not.toContain(':deep(.v-field)');
    expect(panel).toContain('width: 100%; height: 100%; min-width: 0;');
    expect(panel).toContain('haversineMetres(origin, { lat: place.lat, lon: place.lon })');
    expect(view).toContain('pendingTripOrigin.value ?? journey.manualOrigin.value');
    expect(panel).toContain('tripActionLabel?: string');
    expect(panel).toContain(`@click="$emit('select-for-trip', place)"`);
    expect(panel).not.toContain('share-place');
    expect(panel).not.toContain('اشتراک‌گذاری');
    expect(panel).toContain('suggest-mission-stop'); // Mission-only actions remain separate from Trip search.
    expect(view).not.toContain('chooseSearchPlaceAsOrigin');
    expect(view).not.toContain('chooseSearchPlaceAsDestination');
    expect(view).not.toContain('shareSearchPlace');
    expect(body("selectPlace")).not.toContain('journey.select(');
    expect(body("selectPlace")).toContain('tripPickerSheetExpanded.value = false');
  });

  it("opens a real full-screen, scrollable search dialog on phones without changing history or desktop panels", () => {
    expect(view).toContain(':is="isPhone ? VDialog : \'div\'"');
    expect(view).toContain('class="user-map-view__search-dialog"');
    expect(view).toContain('v-bind="isPhone ? phoneSearchDialogProps : {}"');
    expect(view).toContain('@update:model-value="onSearchDialogVisibilityChange"');
    expect(view).toContain('modelValue: activeTool.value === "search"');
    expect(view).toContain('fullscreen: true');
    expect(view).toContain('scrollable: true');
    expect(view).toContain('aria-label="بستن جست‌وجو"');
    expect(view).toContain('id="map-search-panel"');
    expect(view).toContain('<PlaceSearchPanel :api="placeSearch" :ready="!!map" :distance-origin="searchDistanceOrigin"');
    expect(view).toContain('modelValue: activeTool.value === "history"');
    expect(view).toContain('class="user-map-view__history-dialog"');
    expect(view).toContain('tool === "search" && restoreFocus && isPhone.value && (mode.value === "history" || mode.value === "sharing")');
    expect(view).toContain('activeTool.value = returnTool;');
    expect(body("selectPlace")).not.toContain("journey.select(");
    expect(body("selectPlace")).not.toContain("router.push(");
    expect(view).toContain('class="user-map-view__live-dialog"');
    const { descriptor } = parse(view, { filename: "UserMapView.vue" });
    const css = compileStyle({ source: descriptor.styles[0]!.content, filename: "UserMapView.vue", id: "data-v-search-test", scoped: true });
    expect(css.errors).toEqual([]);
    expect(css.code).toContain(".user-map-view__search-dialog");
    expect(css.code).toContain("safe-area-inset-bottom");
    expect(css.code).toContain("overflow-y: auto");
  });

  it("removes a deleted route's search selection without clearing a newly selected result", () => {
    const sheet = readFileSync(new URL("../../components/map/PointRouteSheet.vue", import.meta.url), "utf8");
    expect(sheet).toContain('props.api.clear(); emit("dismiss")'); // Confirmed X bypasses the view's Stop handler.
    expect(body("clearPointRoute")).toContain('journey.clear()'); // Stop/reset uses the same route state.
    const binding = 'watch(() => journey.point.value, (point) => {\n  if (!point) placeSearch.deselect();\n});';
    expect(view).toContain(binding);
    expect(view.indexOf(binding)).toBeGreaterThan(view.indexOf('const placeSearch = usePlaceSearch('));
    expect(view).not.toContain('watch(() => journey.point.value, (point) => {\n  if (!point) placeSearch.deselect();\n}, { flush: "sync" });');
    expect(body("selectPlace")).not.toContain("journey.select(");
  });

  it("focuses a current search hit without changing the trip destination", () => {
    const selection = body("selectPlace");
    expect(selection).toContain('bounds.contains([place.lon, place.lat])');
    expect(selection).toContain('if (current !== place || !placeSearch.select(place)) return;');
    expect(selection).toContain('instance.flyTo(');
    expect(selection).toContain('offset: [0, offsetY]');
    expect(selection).toContain('{ placeSearchSelection: true }');
    expect(selection).toContain('closeTool(false)');
    expect(selection).not.toContain('removeSelectedCompanion()');
    expect(selection).not.toContain('journey.select(');
    expect(selection).not.toContain('router.push(');
    expect(selection).not.toContain('placeSearch.clear()');
    expect(view).toContain('<PointRouteSheet v-show="mode === \'trips\' && !missionActive" ref="pointSheetRef" :api="journey"');
    expect(view).not.toContain('PlaceDetailSheet');
    expect(view).not.toContain('placeDetailOpen');
    expect(view).not.toContain('openSelectedPlaceDetail');
    expect(view).not.toContain('can-show-place-details');
    const sheet = readFileSync(new URL("../../components/map/PointRouteSheet.vue", import.meta.url), "utf8");
    expect(sheet).not.toContain('مقصد انتخاب‌شده');
    expect(sheet).toContain('class="point-route__endpoint-address" dir="auto" :title="destinationAddress">{{ destinationAddress }}</bdi>');
    expect(sheet).not.toContain('point-route-info');
    expect(sheet).not.toContain('<v-bottom-sheet');
    expect(sheet).not.toContain("emit('details')");
    expect(sheet).toContain('api.title.value');
    expect(sheet).toContain('api.address.value');
    expect(sheet).toContain('selectedPointShare(point)');
    expect(sheet).toContain('api.durationLabel.value');
    expect(sheet).toContain('api.distanceLabel.value');
  });

  it("keeps the route pin distinct from search results and accessible after list refresh", () => {
    expect(view).toContain('const selectedSearchPlace = computed(');
    expect(view).toContain('matchesSelectedSearchDestination(\n  selectedSearchPlace.value, journey.knownPlace.value, journey.point.value)');
    expect(view).not.toContain(':search-place="isSelectedSearchDestination ? journey.knownPlace.value : null"');
    expect(body('syncSelectedPlaceMarker')).toContain('isSelectedSearchDestination.value ? null : selectedSearchPlace.value');
    expect(body('syncSelectedPlaceMarker')).toContain('focusSelectedPlace()');
    expect(body('focusSelectedPlace')).toContain('selectPlace(selectedSearchPlace.value, true)');
    expect(view).toContain('watch(() => placeSearch.selectedPlaceId.value,');
    expect(body('attachHold')).toContain('journey.select({ lat: location.lat, lon: location.lng })');
  });
});
