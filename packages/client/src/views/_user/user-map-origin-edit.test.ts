import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const view = readFileSync(new URL("./UserMapView.vue", import.meta.url), "utf8");
const picker = readFileSync(new URL("../../components/map/TripPointPickerSheet.vue", import.meta.url), "utf8");

describe("editing a trip origin", () => {
  it("opens the origin picker over the existing trip and applies the new start", () => {
    const openOrigin = view.slice(view.indexOf("function openOriginPicker()"), view.indexOf("function cancelOriginPicker("));
    const chooseOrigin = view.slice(view.indexOf("function chooseOrigin("), view.indexOf("function confirmOriginCenter("));
    const hold = view.slice(view.indexOf("function attachHold("), view.indexOf("const pointer = (event: PointerEvent)", view.indexOf("function attachHold(")));

    expect(openOrigin).toContain("originPickerOpen.value = true;");
    expect(openOrigin).not.toContain("journey.point.value = null");
    expect(view).toContain("(!journey.point.value || originPickerOpen) && !activeTool && (globalPickMode === 'center' || savedPlacePointerVisible)");
    expect(view).not.toContain("cursor: crosshair");
    expect(view).not.toContain("cursor: grabbing");
    expect(view).toContain("v-if=\"holdSelectIndicator\" class=\"user-map-view__hold-progress\"");
    expect(view).toContain("'--hold-progress': `${holdSelectIndicator.progress * 100}%`");
    expect(view).toContain("holdProgressFrame = requestAnimationFrame(animateHoldSelectIndicator);");
    expect(view).not.toContain("onOriginMapClick");
    expect(view).not.toContain("direct-hint="); // Trip selection guidance belongs outside this sheet.
    expect(view).not.toContain("MapPointPickerControls");
    expect(view).toContain("<TripPointPickerSheet");
    expect(picker).toContain('class="trip-picker__confirm"');
    expect(view).toContain("(!journey.point.value || originPickerOpen)");
    expect(chooseOrigin).toContain("journey.setManualOrigin(selected)");
    expect(hold).toContain("const isOriginActive = originPickerOpen.value ||");
    expect(hold).toContain("if (originPickMode.value !== \"direct\") return;");
    expect(hold).toContain("chooseOrigin({ lat: location.lat, lon: location.lng });");
    const syncOriginMarker = view.slice(view.indexOf("function syncRouteOriginMarker()"), view.indexOf("function paintPointRoute()"));
    expect(syncOriginMarker).toContain("originPickerOpen.value");
    expect(view).toContain("watch(() => originPickerOpen.value, syncRouteOriginMarker, { flush: \"sync\" });");
  });
});
