import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const view = readFileSync(new URL("./UserMapView.vue", import.meta.url), "utf8");

describe("editing a trip origin", () => {
  it("opens the origin picker over the existing trip and applies the new start", () => {
    const openOrigin = view.slice(view.indexOf("function openOriginPicker()"), view.indexOf("function setOriginPickMode("));
    const chooseOrigin = view.slice(view.indexOf("function chooseOrigin("), view.indexOf("function confirmOriginCenter("));
    const hold = view.slice(view.indexOf("function attachHold("), view.indexOf("const pointer = (event: PointerEvent)", view.indexOf("function attachHold(")));

    expect(openOrigin).toContain("originPickerOpen.value = true;");
    expect(openOrigin).not.toContain("journey.point.value = null");
    expect(view).toContain("(!journey.point.value || originPickerOpen) && !activeTool && globalPickMode === 'center'");
    expect(view).toContain("'user-map-view--picking-origin-direct': originPickerOpen && originPickMode === 'direct'");
    expect(view).toContain(".user-map-view--picking-origin-direct .maplibregl-canvas-container) { cursor: crosshair !important; }");
    expect(view).toContain(".user-map-view--picking-origin-direct .maplibregl-canvas-container:active) { cursor: grabbing !important; }");
    expect(view).not.toContain("onOriginMapClick");
    expect(view).toContain("direct-hint=\"برای انتخاب مبدأ، انگشت یا دکمهٔ چپ ماوس را روی نقطهٔ دلخواه نقشه نگه دارید.\"");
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
