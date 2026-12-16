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
    expect(view).toContain("(!journey.point.value || originPickerOpen)");
    expect(chooseOrigin).toContain("journey.setManualOrigin(selected)");
    expect(hold).toContain("const isOriginActive = originPickerOpen.value ||");
    expect(hold).toContain("if (originPickMode.value !== \"direct\") return;");
    expect(hold).toContain("chooseOrigin({ lat: location.lat, lon: location.lng });");
  });
});
