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
  it("uses a shared accessible search field across the route and trip picker", () => {
    const point = readFileSync(new URL("../../components/map/PointRouteSheet.vue", import.meta.url), "utf8");
    const field = readFileSync(new URL("../../components/map/PointSearchField.vue", import.meta.url), "utf8");
    const picker = readFileSync(new URL("../../components/map/TripPointPickerSheet.vue", import.meta.url), "utf8");
    const panel = readFileSync(new URL("../../components/map/PlaceSearchPanel.vue", import.meta.url), "utf8");
    expect(view).toContain(`<PointRouteSheet v-show="mode === 'trips' && !missionActive" ref="pointSheetRef" :api="journey"`);
    expect(view).toContain(':show-search="true" :search-term="placeSearch.term.value"');
    expect(view).toContain('@search-update="placeSearch.update" @search-submit="placeSearch.run()"');
    expect(point).toContain('<PointSearchField v-if="showSearch"');
    expect(field).toContain('ariaLabel: string;');
    expect(field).toContain(`@keydown.enter.prevent="$emit('submit')"`);
    expect(field).toContain(`@keydown.esc.prevent="$emit('clear')"`);
    expect(view).toContain('<TripPointPickerSheet');
    expect(picker).toContain('<PlaceSearchPanel class="trip-picker__search-panel"');
    expect(picker).toContain('@focus="openSearch"');
    expect(picker).toContain(`@select="$emit('focus-result', $event)"`);
    expect(picker).not.toContain("trip-action-label");
    expect(picker).not.toContain("select-for-trip");
    expect(view).toContain('@focus-result="selectPlace"');
    expect(view).not.toContain("chooseTripSearchResult");
    expect(panel).not.toContain("tripActionLabel");
    expect(panel).not.toContain("select-for-trip");
    expect(panel).toContain('distanceLabel(place)');
    expect(panel).toContain('haversineMetres(origin, { lat: place.lat, lon: place.lon })');
    expect(view).toContain('function openRouteSearch(): void { void selectTool("search"); }');
    expect(view).not.toContain('id="map-tool-search"');
  });

  it("keeps trip search within its expandable sheet and separates focus from endpoint assignment", () => {
    const picker = readFileSync(new URL("../../components/map/TripPointPickerSheet.vue", import.meta.url), "utf8");
    const panel = readFileSync(new URL("../../components/map/PlaceSearchPanel.vue", import.meta.url), "utf8");
    const field = readFileSync(new URL("../../components/map/PointSearchField.vue", import.meta.url), "utf8");
    expect(view).toContain('class="user-map-view__trip-picker-host"');
    expect(view).toContain('@update:expanded="tripPickerSheetExpanded = $event"');
    expect(view).toContain("function showTripSearchResultsOnMap(): void {");
    expect(picker).not.toContain("select-search-result");
    expect(view).not.toContain("chooseTripSearchResult");
    expect(view).toContain("function selectPlace(place: GeocodeResult, fromMap = false): Promise<void>");
    expect(picker).toContain("function openSearch(): void {");
    expect(picker).toContain('transitionPickerState("search", true');
    expect(picker).toContain("function returnToOverview(): void {");
    expect(picker).toContain(`emit("search-active", false)`);
    expect(picker).toContain(".trip-picker__search--results { flex: 1 1 auto; min-height: 0;");
    expect(picker).toContain("height: auto; max-height: inherit;");
    expect(view).toContain('.user-map-view__trip-picker-host--expanded { max-height: min(88dvh, 42rem); }');
    expect(picker).not.toContain("height: 100dvh");
    expect(view).toContain("tripPickerObserver = new ResizeObserver(update)");
    expect(view).toContain("map.value?.setPadding({ top: 0, right: 0, bottom: nextPadding, left: 0 })");
    expect(panel).toContain('role="search"');
    expect(panel).toContain('class="place-search__compact-divider" role="separator"');
    expect(panel).toContain(".place-search__compact-divider { flex: 0 0 1px; width: 100%;");
    expect(panel).toContain(".place-search--compact {\n  display: flex; flex-direction: column;");
    expect(panel).toContain('<Transition name="place-search-results">');
    expect(panel).toContain(".place-search-results-enter-active, .place-search-results-leave-active");
    expect(panel).toContain("transition: opacity .16s ease, transform .22s cubic-bezier(.2, .75, .25, 1)");
    expect(panel).toContain(".place-search-results-leave-active");
    expect(panel).not.toContain("transition: grid-template-rows");
    expect(panel).not.toContain("width: 100%; height: 100%; min-width: 0;");
    expect(panel).toContain(`:label="'نام مکان یا خیابان'"`);
    expect(panel).toContain(":placeholder=\"compact ? '' : 'حداقل ۲ حرف'\"");
    expect(field).toContain(':label="label"');
    expect(field).toContain(':placeholder="placeholder"');
    expect(panel).toContain('role="list"');
    expect(panel).toContain('aria-pressed="api.selectedPlaceId.value === place.placeId"');
    expect(panel).not.toContain("tripActionLabel");
    expect(panel).not.toContain("select-for-trip");
    expect(picker).not.toContain("انتخاب به‌عنوان ${endpointName}");
    expect(panel).not.toContain("set-origin");
    expect(panel).not.toContain("set-destination");
    expect(panel).not.toContain("share-place");
    expect(panel).not.toContain("اشتراک‌گذاری");
  });

  it("uses a responsive picker sheet with scrollable search and measured map clearance", () => {
    const picker = readFileSync(new URL("../../components/map/TripPointPickerSheet.vue", import.meta.url), "utf8");
    const panel = readFileSync(new URL("../../components/map/PlaceSearchPanel.vue", import.meta.url), "utf8");
    expect(view).toContain("tripPickerObserver = new ResizeObserver(update)");
    expect(view).toContain("map.value?.setPadding({ top: 0, right: 0, bottom: nextPadding, left: 0 })");
    expect(view).toContain('class="user-map-view__trip-picker-host"');
    expect(picker).toContain(".trip-picker__search--results { flex: 1 1 auto; min-height: 0;");
    expect(picker).toContain(".trip-picker__overview, .trip-picker__all-trips { flex: 1 1 auto; min-height: 0; overflow-y: auto;");
    expect(picker).toContain(".trip-picker--expanded, .trip-picker--expanded .trip-picker__card { max-height: inherit;");
    expect(picker).toContain("@media (max-width: 599px)");
    expect(picker).not.toContain("@pointerdown");
    expect(view).not.toContain("startTripPickerDrag");
    expect(panel).not.toContain("tripActions");
    expect(panel).not.toContain("set-origin");
    expect(panel).not.toContain("set-destination");
    expect(panel).not.toContain("share-place");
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
