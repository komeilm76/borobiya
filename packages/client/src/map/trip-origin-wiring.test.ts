import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "vue/compiler-sfc";

const map = readFileSync(new URL("../views/_user/UserMapView.vue", import.meta.url), "utf8");
const sheet = readFileSync(new URL("../components/map/PointRouteSheet.vue", import.meta.url), "utf8");

describe("manual travel origin map picker", () => {
  it("separates origin controls and routing from the destination picker", () => {
    expect(sheet).toMatch(/id="map-origin-picker-open"[\s\S]*?:disabled="!canChooseOrigin"/);
    expect(sheet).toContain("emit('choose-origin')");
    expect(sheet).toContain("'use-gps-origin': []");
    expect(sheet).toContain("api.manualOrigin.value ? 'مبدأ دستی'");
    expect(sheet).toContain("مسیر پیش‌نمایش");
    expect(sheet).toContain("شروع راهبری از GPS");
    expect(sheet).toContain("شروع و انتظار برای GPS");
    const picker = readFileSync(new URL("../components/map/TripPointPickerSheet.vue", import.meta.url), "utf8");
    expect(picker).not.toContain("use-gps-origin");
    expect(picker).not.toContain("مبدأ من GPS");
    expect(map).toContain("<TripPointPickerSheet");
    expect(map).toContain(':step="tripStep" :pick-mode="globalPickMode"');
    expect(map).toContain('@confirm-center="confirmActiveTripCenter"');
    expect(picker).toContain('id="map-trip-picker-confirm"');
    expect(picker).toContain('@click="$emit(\'confirm-center\')"');
    expect(map).toContain('class="user-map-view__trip-picker-map-controls"');
    expect(map).toContain('tripPickerMapControlsVisible');
    expect(map).not.toContain('@toggle-pick-mode');
    expect(picker).not.toContain("trip-picker__header");
    expect(picker).not.toContain("mapInstruction");
    expect(map).not.toContain("useGpsOriginFromPicker");
    expect(map).not.toContain("MapPointPickerControls"); // The rebuilt sheet owns picker instructions and confirmation.
    expect(map).toContain('@choose-origin="openOriginPicker" @choose-destination="openDestinationPicker" @use-gps-origin="useGpsOrigin"');
    expect(map).toContain('journey.setManualOrigin(selected)');
    expect(map).toContain('journey.setManualOrigin(null)');
    expect(map).toContain('if (isOriginActive) {\n      if (originPickMode.value !== "direct") return;');
    expect(map).toContain('chooseOrigin({ lat: location.lat, lon: location.lng });');
    expect(map).not.toContain('direct-hint="برای انتخاب مبدأ');
    expect(map).not.toContain('direct-hint="برای انتخاب مقصد');
    expect(map).toContain('function confirmActiveTripCenter(): void {');
    expect(map).toContain('if (tripStep.value === "origin") confirmOriginCenter();');
    expect(map).not.toContain('onOriginMapClick');
    // Vue evaluates watched sources during setup, so journey must exist first.
    expect(map.indexOf('watch(() => journey.sheetOpen.value, (open) => {'))
      .toBeGreaterThan(map.indexOf('const journey = usePointRoute('));
    expect(map).toContain('if (originPickerOpen.value) return;\n  if (!routeChoicesOpen.value) openRouteChoices();');
  });

  it("preserves cancellation, mobile map room, map bounds and location labeling", () => {
    expect(map).toContain('originPickMode.value === "center") originCenterPreview.value = null');
    expect(map).toContain('originCenterPreview.value = centerPinPoint(map.value)');
    expect(map).toContain('if (!point) { originPickError.value =');
    expect(map).toContain('bounds && !bounds.contains([lon, selected.lat])');
    expect(map).toContain('@keydown.esc="onOriginPickerEscape"');
    expect(map).toContain('else if (originPickerOpen.value) cancelOriginPicker()');
    expect(map).toContain('if ((isPhone.value || originPickerOpen.value) &&');
    expect(map.indexOf('else if (originPickerOpen.value) cancelOriginPicker()'))
      .toBeLessThan(map.indexOf('else if (activeTool.value) closeTool()'));
    expect(map).toContain('class="user-map-view__trip-picker-host"');
    expect(map).toContain('.user-map-view--picking-origin .user-map-view__search { display: none !important; }');
    expect(map).toContain('.user-map-view--picking-origin .user-map-view__search { display: none !important; }');
    expect(map).toContain(':global(.user-map-view--picking-origin .maplibregl-marker *) { pointer-events: none !important; }');
    expect(map).toContain('if (activeTool.value) closeTool(false)');
    expect(map).toContain('if (!open) cancelOriginPicker(false)');
    expect(map).toContain('if (next !== "trips") { cancelSavePlacePick(); tripPickerOpen.value = false;');
    expect(map).toContain('if (savePlacePickPending.value) {');
    expect(map).toContain('savePlacePoint.value = { lat: location.lat, lon: location.lng };');
    const clearRoute = map.slice(map.indexOf("function clearPointRoute(): void {"), map.indexOf("function focusDestinationMarker(): void {"));
    expect(clearRoute).toContain("cancelOriginPicker(false);");
    expect(clearRoute).toContain("journey.setManualOrigin(null);");
    expect(clearRoute).toContain("journey.clear();");
    expect(clearRoute.indexOf("cancelOriginPicker(false);")).toBeLessThan(clearRoute.indexOf("journey.clear();"));
    expect(map).toContain('journey.manualOrigin.value ?? journey.plannedFrom.value');
    expect(map).toContain('originReverse.select(origin.lat, origin.lon)');
    expect(map).toContain("{ caption: journey.manualOrigin.value ? \"مبدأ دستی\" : \"مبدأ\" }");
    expect(map).toContain('!journey.point.value && !originPickerOpen');
  });

  it("compiles both templates", () => {
    for (const [source, name] of [[map, "UserMapView"], [sheet, "PointRouteSheet"]]) {
      const parsed = parse(source, { filename: `${name}.vue` });
      expect(parsed.errors).toEqual([]);
      expect(parsed.descriptor.template).not.toBeNull();
    }
  });
});
