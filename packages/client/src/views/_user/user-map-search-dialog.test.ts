import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileStyle, parse } from "vue/compiler-sfc";

// Source/style contracts only; project policy forbids mounting .vue components in unit tests.
const view = readFileSync(new URL("./UserMapView.vue", import.meta.url), "utf8");
function body(name: string): string {
  const start = view.indexOf(`function ${name}(`);
  expect(start, name).toBeGreaterThan(-1);
  const next = view.indexOf("\nfunction ", start + 1);
  return view.slice(start, next < 0 ? view.length : next);
}

describe("map place search handoff", () => {
  it("uses one shared phone Search action and a persistent wide-screen widget", () => {
    const point = readFileSync(new URL("../../components/map/PointRouteSheet.vue", import.meta.url), "utf8");
    const choices = readFileSync(new URL("../../components/map/PointRouteChoicesSheet.vue", import.meta.url), "utf8");
    expect(view).toContain('v-show="!isPhone || activeTool === \'search\'"'); // Persistent tablet/desktop widget.
    expect(view).toContain('<PointRouteSheet v-show="mode === \'trips\' && !missionActive" ref="pointSheetRef" :api="journey"');
    expect(view).toContain(':choices-open="routeChoicesOpen || transportChoicesOpen" :picking-origin="originPickerOpen"');
    expect(view).toContain(':show-search="true" :search-term="placeSearch.term.value"');
    expect(view).toContain('@search-update="placeSearch.update" @search-submit="placeSearch.run()"');
    expect(view).toContain('<PointRouteChoicesSheet :api="journey" :open="routeChoicesOpen && mode === \'trips\' && !missionActive" :show-search="false"');
    expect(point).toContain('<v-text-field v-if="showSearch" class="point-route__search point-route__search--mobile"');
    expect(point).toContain('<v-btn v-if="showSearch" class="point-route__search--desktop" icon="mdi-magnify"');
    expect(point).toContain('@click="emit(\'search\')"');
    expect(view).toContain('@search="openRouteSearch"');
    expect(point).toContain("@media (max-width: 599px)");
    expect(point).toContain('@keydown.enter.prevent="emit(\'search-submit\')"');
    expect(choices).toContain('<v-btn v-if="showSearch" icon="mdi-magnify"');
    expect(view).toContain('v-if="isPhone" id="map-tool-search" class="user-map-view__search-action"');
    expect(view).not.toContain('map-navigation-search-toggle');
    expect(view).not.toContain('user-map-view__mission-search');
    expect(view).toContain('const wasSearching = activeTool.value === "search";'); // Resize reuses the one search surface.
    expect(view).toContain('if (wasSearching) void nextTick(');
    expect(view.match(/<PlaceSearchPanel :api="placeSearch"/g)).toHaveLength(1);
    expect(view).not.toContain('id="map-navigation-search"');
    expect(view).toContain("document.getElementById('map-search-panel')?.focus({ preventScroll: true })");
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
    expect(view).toContain('<PlaceSearchPanel :api="placeSearch" :ready="!!map" @select="selectPlace" @show-all="showAllSearchResults" />');
    expect(view).toContain('modelValue: activeTool.value === "history"');
    expect(view).toContain('class="user-map-view__history-dialog"');
    expect(view).toContain('tool === "search" && restoreFocus && isPhone.value && (mode.value === "history" || mode.value === "sharing")');
    expect(view).toContain('activeTool.value = returnTool;');
    expect(body("selectPlace")).toContain('const changeTab = mode.value !== "trips";');
    expect(body("selectPlace")).toContain('query: workspaceTabQuery(route.query, "trips")');
    expect(body("selectPlace")).toContain('mode.value === "trips" && journey.sheetOpen.value');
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
    expect(body("selectPlace")).toContain('journey.select({ lat: place.lat, lon: place.lon }, place)');
  });

  it("routes a current search hit to one navigation sheet without a duplicate POI modal", () => {
    const selection = body("selectPlace");
    expect(selection).toContain('bounds.contains([place.lon, place.lat])');
    expect(selection).toContain('if (current !== place) return;');
    expect(selection).toContain('if (!placeSearch.select(place)) return;');
    expect(selection).toContain('instance.flyTo(');
    expect(selection).toContain('offset: [0, offsetY]');
    expect(selection).toContain('{ placeSearchSelection: true }');
    expect(selection).toContain('closeTool(false)');
    expect(selection).toContain('removeSelectedCompanion()');
    expect(selection).toContain('journey.select({ lat: place.lat, lon: place.lon }, place)');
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
    expect(body('syncSelectedPlaceMarker')).toContain('openSelectedPlaceRoute()');
    expect(body('openSelectedPlaceRoute')).toContain('selectPlace(selectedSearchPlace.value, true)');
    expect(view).toContain('watch(() => placeSearch.selectedPlaceId.value,');
    expect(body('attachHold')).toContain('journey.select({ lat: location.lat, lon: location.lng })');
  });
});
