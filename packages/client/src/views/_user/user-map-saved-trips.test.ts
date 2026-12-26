import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const view = readFileSync(new URL("./UserMapView.vue", import.meta.url), "utf8");
const card = readFileSync(new URL("../../components/map/SavedTripBookmarkCard.vue", import.meta.url), "utf8");

describe("saved trip bookmarks", () => {
  it("shows at most two trips without a pre-open scrollbar and keeps a full-list action", () => {
    const desktopSection = view.slice(
      view.indexOf('class="user-map-view__saved-trips user-map-view__saved-trips--desktop"'),
      view.indexOf('class="user-map-view__saved-trips user-map-view__saved-trips--mobile"'),
    );
    expect(desktopSection).toContain("savedTrips.slice(0, 2)");
    expect(view).toContain("savedTrips.slice(0, 2)");
    expect(view).not.toContain("نمایش سفرهای بیشتر");
    expect(view).toContain("class=\"user-map-view__saved-trips-all\"");
    expect(view).toContain(".user-map-view__saved-trips-list { display: grid; gap: .4rem; min-width: 0; }");
    expect(view).not.toContain(".user-map-view__saved-trips-list { display: grid; gap: .4rem; min-width: 0; max-height:");
    expect(view).toContain("@click=\"openAllSavedTrips\"");
    expect(view).toContain("'user-map-view__point-picker--saved-trips': tripPickerSavedTripsActive");
    expect(view).toContain("user-map-view__saved-trips-full-list");
    expect(view).not.toContain("user-map-view__saved-trips-dialog");
    expect(view).toContain("padding: .05rem .15rem .15rem .05rem");
    expect(view).toContain("overflow-y: auto; overscroll-behavior: contain; padding: .1rem .1rem .25rem"); // Scrolling belongs to the opened full list only.
    expect(view).toContain("max-height: min(72dvh, 34rem)");
    expect(view).toContain("class=\"user-map-view__saved-trips user-map-view__saved-trips--desktop\"");
    expect(view).toContain("v-if=\"savedTrips.length > 2\" class=\"user-map-view__saved-trips-actions\"");
    expect(view).toContain("user-map-view__point-picker--saved-trips .user-map-view__saved-trips-full-list");
    expect(view).toContain("class=\"user-map-view__saved-trips-full-back\"");
    expect(view).toContain("class=\"user-map-view__saved-trips-actions user-map-view__saved-trips-actions--mobile-footer\"");
    expect(view).toContain("</div>\n      <div v-if=\"isPhone && savedTrips.length > 2 && !tripPickerSavedTripsActive && !tripPickerSearchActive\"");
    expect(view).toContain("@media (min-width: 600px)");
  });

  it("provides route selection and edit/delete actions that persist bookmark changes", () => {
    expect(card).toContain('<article class="saved-trip-card" role="listitem">');
    expect(card).toContain('<div class="saved-trip-card__select" role="button" tabindex="0"');
    expect(card).not.toContain('<button class="saved-trip-card__select"');
    expect(card).toContain('@click="selectTrip"');
    expect(card).toContain('@keydown.enter.prevent="selectTrip"');
    expect(card).toContain('@keydown.space.prevent="selectTrip"');
    expect(card).toContain('emit("select", props.trip)');
    expect(card).toContain('@click.stop'); // The menu remains a separate action without selecting the trip.
    expect(card).toContain("@click=\"$emit('edit', trip)\"");
    expect(card).toContain("@click=\"$emit('delete', trip)\"");
    expect(card).not.toContain("saved-trip-card__caption");
    expect(card).not.toContain("مبدأ سفر");
    expect(card).not.toContain("mdi-chevron-left");
    expect(card).not.toContain("saved-trip-card__open");
    expect(card).toContain("padding: .35rem .5rem");
    expect(card).toContain("flex: 0 0 34px; width: 34px; height: 34px;");
    expect(view).toContain("function saveEditedTrip(): void");
    expect(view).toContain("function confirmDeleteSavedTrip(): void");
    expect(view).toContain("persistSavedTrips();");
    expect(view).toContain("function chooseSavedTripFromFullList(trip: SavedTrip): void");
  });
});
