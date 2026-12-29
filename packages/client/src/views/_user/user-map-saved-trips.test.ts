import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "vue/compiler-sfc";

const view = readFileSync(new URL("./UserMapView.vue", import.meta.url), "utf8");
const sheet = readFileSync(new URL("../../components/map/TripPointPickerSheet.vue", import.meta.url), "utf8");
const card = readFileSync(new URL("../../components/map/SavedTripBookmarkCard.vue", import.meta.url), "utf8");

describe("saved trip bookmarks", () => {
  it("keeps a short preview in the picker and opens the complete list as a dedicated sheet view", () => {
    expect(sheet).toContain("savedTrips.slice(0, 2)");
    expect(sheet).toContain("@click=\"showAllTrips\"");
    expect(sheet).toContain("function showAllTrips(): void {");
    expect(sheet).toContain('transitionPickerState("all-trips", true');
    expect(sheet).toContain("emit(\"saved-trips-active\", true)");
    expect(sheet).toContain("function returnToOverview(): void {");
    expect(sheet).toContain('ref="overviewRef" class="trip-picker__overview trip-picker__view-content" tabindex="-1" data-picker-focus');
    expect(sheet).toContain("overviewRef.value?.focus({ preventScroll: true })");
    expect(sheet).not.toContain('querySelector<HTMLElement>(".trip-picker__search-panel input")');
    expect(sheet).toContain("emit(\"saved-trips-active\", false)");
    expect(sheet).toContain("v-for=\"trip in savedTrips\"");
    expect(sheet).toContain("هنوز مسیری نشانک نشده است. مسیرهای پرتکرارتان را ذخیره کنید تا بعداً با یک لمس انتخاب شوند.");
    expect(sheet).toContain('role="list"');
    expect(sheet).toContain('aria-label="همهٔ سفرهای نشانک‌شده"');
    expect(sheet).toContain('id="trip-picker-all-trips"');
    expect(sheet).toContain('aria-label="همهٔ سفرهای نشانک‌شده" tabindex="-1"');
    expect(view).toContain("@saved-trips-active=\"tripPickerSavedTripsActive = $event");
    expect(view).toContain('@update:expanded="tripPickerSheetExpanded = $event"');
    expect(view).toContain("@select-trip=\"chooseSavedTrip\"");
    expect(view).toContain("@edit-trip=\"updateSavedTripNames\"");
    expect(view).toContain("@delete-trip=\"deleteSavedTripById\"");
    expect(sheet).toContain(".trip-picker__all-trips { flex: 1 1 auto");
    expect(sheet).toContain("overflow-y: auto; overscroll-behavior: contain");
    expect(view).toContain("new ResizeObserver(update)");
  });

  it("keeps saved items compact and helper text high-contrast", () => {
    expect(sheet).toContain("min-height: 30px; max-width: 10rem");
    expect(sheet).toContain("min-height: 30px; padding: .08rem .16rem");
    expect(sheet).toContain("gap: .15rem; min-width: 0; min-height: 30px");
    expect(sheet).toContain("font-size: .72rem; font-weight: 700");
    expect(sheet).toContain("scrollbar-width: thin;");
    expect(sheet).toContain("function scrollSavedPlaces(event: WheelEvent): void {");
    expect(sheet).toContain("list.scrollBy({ left: event.deltaY, behavior: \"auto\" });");
    expect(sheet).toContain(".trip-picker__places { flex-direction: row; overflow-x: auto; overflow-y: hidden; max-width: 100%;");
    expect(sheet).toContain(".trip-picker__place { flex: 0 0 auto; max-width: 8rem;");
    expect(sheet).toContain(".trip-picker__section-heading h3 { margin: 0; font-size: .82rem; font-weight: 850; }");
    expect(sheet).not.toContain("trip-picker__search-hint");
    expect(sheet).not.toContain("use-gps-origin");
    expect(sheet).not.toContain("مبدأ من GPS");
    expect(sheet).toContain("min-height: 40px; height: 40px; padding-inline: .7rem; font-size: .82rem");
    expect(card).toContain("border: 1px solid rgba(var(--v-theme-on-surface), .08);");
    expect(card).toContain("0 1px 4px rgba(8, 21, 38, .045)");
    expect(card).toContain("width: 28px; height: 28px");
    expect(card).toContain("font-size: .82rem; font-weight: 650");
    expect(card).toContain("width: 36px; height: 36px");
  });

  it("centers a saved place as a preview without immediately choosing the trip endpoint", () => {
    const selectSavedPlace = view.slice(view.indexOf("function chooseSavedPlace("), view.indexOf("const pendingTripOrigin", view.indexOf("function chooseSavedPlace(")));
    expect(selectSavedPlace).toContain("instance.easeTo({ center: [point.lon, point.lat], duration: 500 });");
    expect(selectSavedPlace).toContain('savedPlacePointerVisible.value = globalPickMode.value === "direct";');
    expect(selectSavedPlace).not.toContain("chooseOrigin(");
    expect(selectSavedPlace).not.toContain("applyTripDestination(");
    expect(view).toContain("(globalPickMode === 'center' || savedPlacePointerVisible)");
    expect(view).toContain('if (globalPickMode.value === "direct") savedPlacePointerVisible.value = false;');
  });

  it("shows a readable count alongside save, and supports saving a directly touched map point", () => {
    expect(sheet).toContain("savedPlaces.length || preview || pickMode === 'direct'");
    expect(sheet).toContain('class="trip-picker__count"');
    expect(sheet).toContain("`${savedPlaces.length} مکان ذخیره‌شده`");
    expect(sheet).toContain("rgb(var(--v-theme-on-surface))");
    expect(sheet).toContain("height: 1.15rem;");
    expect(sheet).toContain("border: 0; border-radius: 999px;");
    expect(sheet).toContain("<div class=\"trip-picker__section-title\">");
    expect(sheet).toContain("@click=\"beginSavePlace\"");
    expect(sheet).not.toContain('v-if="preview" size="small" variant="text" color="primary"');
    expect(sheet).toContain('"request-save-place-point": []');
    expect(sheet).toContain('"cancel-save-place-pick": []');
    expect(sheet).toContain("watch(() => props.savePoint, (point) => {");
    expect(sheet).toContain("const point = existing ?? props.savePoint ?? props.preview;");
    expect(sheet).toContain(':disabled="!placeDraft.label.trim() || (!placeBeingEdited && !savePoint && !preview)"');
    expect(sheet).toContain('@update:model-value="onPlaceEditorVisibilityChange"');
    expect(sheet).toContain("function onPlaceEditorVisibilityChange(open: boolean): void {");
    expect(sheet).toContain('if (!open && props.savePoint) emit("cancel-save-place-pick");');
    expect(sheet).toContain("function cancelPlaceEditor(): void { onPlaceEditorVisibilityChange(false); }");
    expect(sheet).toContain('@click="cancelPlaceEditor">انصراف</v-btn>');
    expect(view).toContain('@request-save-place-point="requestSavePlacePoint"');
    expect(view).toContain('@cancel-save-place-pick="cancelSavePlacePick"');
    expect(view).toContain(':save-point="savePlacePoint" :save-place-pick-pending="savePlacePickPending"');
    expect(view).toContain("if (savePlacePickPending.value) {");
    expect(view).toContain('savePlacePoint.value = { lat: location.lat, lon: location.lng };');
    expect(view).toContain('@save-place="savePickedPlace"');
    expect(view).toContain("watch(tripPickerHostVisible, (visible) => {");
    expect(view).toContain("savedPlacePointerVisible.value = false;");
    expect(view.indexOf("const journey = usePointRoute")).toBeLessThan(view.indexOf("watch(tripPickerHostVisible"));
  });

  it("omits the confirmation footer in direct touch mode unless it contains an error", () => {
    expect(sheet).toContain('v-if="view !== \'all-trips\' && (error || (view === \'overview\' && pickMode === \'center\'))"');
    expect(sheet).toContain('v-if="view === \'overview\' && pickMode === \'center\'" id="map-trip-picker-confirm"');
  });

  it("persists edits and deletions per account and restores the selected route safely", () => {
    expect(view).toContain("borobiya:saved-trips:");
    expect(view).toContain("function updateSavedTripNames(update:");
    expect(view).toContain("trip.originLabel = update.originLabel.trim()");
    expect(view).toContain("trip.destinationLabel = update.destinationLabel.trim()");
    expect(view).toContain("function deleteSavedTripById(id: string): void");
    expect(view).toContain("persistSavedTrips();");
    expect(view).toContain("function chooseSavedTrip(trip: SavedTrip): void");
    expect(view).toContain("journey.select(trip.destination)");
    expect(view).toContain("journey.setManualOrigin(trip.origin)");
    expect(view).toContain("journey.routesVisible.value = true");
  });

  it("exposes accessible, separate selection and management actions on each bookmark", () => {
    expect(card).toContain('<article class="saved-trip-card" role="listitem">');
    expect(card).toContain('<button type="button" class="saved-trip-card__select"');
    expect(card).not.toContain('role="button"');
    expect(card).toContain('@click="selectTrip"');
    expect(card).toContain('emit("select", props.trip)');
    expect(card).toContain('@click.stop');
    expect(card).toContain("@click=\"$emit('edit', trip)\"");
    expect(card).toContain("@click=\"$emit('delete', trip)\"");
    expect(card).toContain("focus-visible");
    expect(card).toContain("forced-colors");
  });

  it("keeps picker height content-driven, caps the sheet, and scrolls overflowing views", () => {
    expect(sheet).toContain(".trip-picker { display: flex; width: 100%; height: auto; max-height: inherit;");
    expect(sheet).toContain(".trip-picker__card { display: flex; flex: 1 1 auto; width: 100%; height: auto; max-height: inherit;");
    expect(sheet).toContain(".trip-picker__overview, .trip-picker__all-trips { flex: 1 1 auto; min-height: 0; overflow-y: auto;");
    expect(sheet).toContain(".trip-picker__search--results :deep(.place-search__content) { flex: 1 1 auto; min-height: 0; max-height: none; overflow-y: auto;");
    expect(sheet).toContain(".trip-picker__view-stack { flex: 1 1 auto; overflow: hidden; }");
    expect(sheet).toContain(".trip-picker__subnav-frame, .trip-picker__search-frame, .trip-picker__view-frame, .trip-picker__footer-frame {");
    expect(sheet).toContain("function animatePickerHeight(): void {");
    expect(sheet).toContain("element.animate(");
    expect(sheet).toContain("[{ height: `${fromHeight}px` }, { height: `${toHeight}px` }]");
    expect(sheet).toContain("animation.onfinish = () => {");
    expect(sheet).toContain("window.matchMedia(\"(prefers-reduced-motion: reduce)\")");
    expect(sheet).not.toContain("host.style.height");
    expect(sheet).not.toContain("card.style.height");
    expect(sheet).not.toContain("height: 100dvh");
    expect(sheet).toContain('transitionPickerState("search", true');
    expect(sheet).toContain('transitionPickerState("all-trips", true');
    expect(sheet).toContain('transitionPickerState("overview", false');
    expect(view).toContain('max-height: min(68dvh, 42rem);');
    expect(view).toContain('.user-map-view__trip-picker-host--expanded { max-height: min(88dvh, 42rem); }');
    expect(view).not.toContain(".user-map-view__trip-picker-host { transition: max-height");
    expect(view).not.toContain("measureCollapsedTripPickerHeight");
    expect(view).not.toContain(".user-map-view__trip-picker-host--expanded { top: 0; height: 100dvh;");
  });

  it("keeps the search back control icon-only and on the left in the RTL picker", () => {
    expect(sheet).toContain('key="search-subnav" class="trip-picker__subnav-frame"');
    expect(sheet).toContain('class="trip-picker__subnav trip-picker__subnav--search"');
    expect(sheet).toContain('v-btn icon="mdi-arrow-right" size="small"');
    expect(sheet).toContain(':aria-label="`بازگشت به انتخاب ${endpointName}`"');
    expect(sheet).toContain(".trip-picker__subnav--search { justify-content: flex-end; }");
    const searchSubnavStart = sheet.indexOf('<div v-if="view === \'search\'');
    const searchSubnav = sheet.slice(searchSubnavStart, sheet.indexOf("</div>", searchSubnavStart));
    expect(searchSubnav).not.toContain("بازگشت به انتخاب {{ endpointName }}");
  });

  it("animates picker state and bookmark changes while respecting reduced-motion preferences", () => {
    expect(sheet).toContain('<Transition name="trip-picker-view" @after-enter="focusViewAfterEnter">');
    expect(sheet).toContain('<Transition name="trip-picker-subnav">');
    expect(sheet).toContain('<Transition name="trip-picker-search">');
    expect(sheet).toContain('<Transition name="trip-picker-footer">');
    expect(sheet).toContain('<TransitionGroup name="trip-picker-place"');
    expect(sheet).toContain('<TransitionGroup name="trip-picker-trip"');
    expect(sheet).toContain(".trip-picker-view-enter-active");
    expect(sheet).toContain(".trip-picker-view-leave-active, .trip-picker-subnav-leave-active");
    expect(sheet).toContain("position: absolute; inset-block-start: 0; inset-inline: 0; width: 100%; pointer-events: none;");
    expect(sheet).not.toContain("transition: grid-template-rows");
    expect(sheet).toContain(".trip-picker-place-leave-active, .trip-picker-trip-leave-active { position: absolute; pointer-events: none; }");
    expect(sheet).toContain(".trip-picker-place-move");
    expect(sheet).toContain("@media (prefers-reduced-motion: no-preference)");
    expect(sheet).toContain("function focusViewAfterEnter(element: Element): void {");
  });

  it("declares and emits the state events wired by the map view", () => {
    const parsed = parse(sheet, { filename: "TripPointPickerSheet.vue" });
    expect(parsed.errors).toEqual([]);
    expect(parsed.descriptor.template).not.toBeNull();
    for (const event of ["search-active", "saved-trips-active", "select-trip", "edit-trip", "delete-trip"]) {
      expect(sheet).toContain(`\"${event}\":`);
    }
  });
});
