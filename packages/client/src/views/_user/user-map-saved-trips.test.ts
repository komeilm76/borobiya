import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const view = readFileSync(new URL("./UserMapView.vue", import.meta.url), "utf8");
const card = readFileSync(new URL("../../components/map/SavedTripBookmarkCard.vue", import.meta.url), "utf8");

describe("saved trip bookmarks", () => {
  it("shows two mobile cards with a full-width all-trips dialog and a scrollable four-card desktop list", () => {
    expect(view).toContain("savedTrips.slice(0, 2)");
    expect(view).toContain("class=\"user-map-view__saved-trips-more\"");
    expect(view).toContain("class=\"user-map-view__saved-trips-dialog\"");
    expect(view).toContain("max-height: 17.5rem; overflow-y: auto");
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
    expect(view).toContain("function chooseSavedTripFromModal(trip: SavedTrip): void");
  });
});
