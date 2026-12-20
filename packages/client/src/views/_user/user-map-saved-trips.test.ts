import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const view = readFileSync(new URL("./UserMapView.vue", import.meta.url), "utf8");
const card = readFileSync(new URL("../../components/map/SavedTripBookmarkCard.vue", import.meta.url), "utf8");

describe("saved trip bookmarks", () => {
  it("keeps the mobile list compact, expands inline with scrolling, and offers a full-sheet all-trips view", () => {
    expect(view).toContain("savedTrips.slice(0, savedTripsInlineExpanded ? savedTrips.length : 2)");
    expect(view).toContain("class=\"user-map-view__saved-trips-more\"");
    expect(view).toContain(".user-map-view__saved-trips-list { display: grid; gap: .4rem; min-width: 0; max-height: 9rem; overflow-y: auto;");
    expect(view).toContain("user-map-view__saved-trips-list--expanded { max-height: min(15rem, 34dvh);");
    expect(view).toContain("@click=\"openAllSavedTrips\"");
    expect(view).toContain("'user-map-view__point-picker--saved-trips': tripPickerSavedTripsActive");
    expect(view).toContain("user-map-view__saved-trips-full-list");
    expect(view).not.toContain("user-map-view__saved-trips-dialog");
    expect(view).toContain("max-height: 9rem; padding: .05rem .15rem .15rem .05rem");
    expect(view).toContain("max-height: min(72dvh, 34rem)");
    expect(view).toContain("@media (min-width: 600px)");
  });

  it("provides route selection and edit/delete actions that persist bookmark changes", () => {
    expect(card).toContain("@click=\"$emit('select', trip)\"");
    expect(card).toContain("@click=\"$emit('edit', trip)\"");
    expect(card).toContain("@click=\"$emit('delete', trip)\"");
    expect(view).toContain("function saveEditedTrip(): void");
    expect(view).toContain("function confirmDeleteSavedTrip(): void");
    expect(view).toContain("persistSavedTrips();");
    expect(view).toContain("function chooseSavedTripFromFullList(trip: SavedTrip): void");
  });
});
