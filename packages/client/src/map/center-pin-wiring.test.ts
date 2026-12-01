import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileStyle, compileTemplate, parse } from "vue/compiler-sfc";

const sos = readFileSync(new URL("../components/sos/SosRequestSheet.vue", import.meta.url), "utf8");
const mission = readFileSync(new URL("../views/_user/UserMissionView.vue", import.meta.url), "utf8");
const trips = readFileSync(new URL("../views/_user/UserMapView.vue", import.meta.url), "utf8");
const pin = readFileSync(new URL("../components/map/MapCenterPin.vue", import.meta.url), "utf8");

describe("two explicit, switchable map point selection modes", () => {
  it("pins a non-interactive marker tip to the actual viewport center in every flow", () => {
    expect(pin).toContain('inset: 0; pointer-events: none');
    expect(pin).toContain('left: 50%; top: 50%');
    expect(sos).toContain("<MapCenterPin v-if=\"pickerMode === 'center'\" />");
    expect(sos).toContain('.sos-sheet__map-wrap {\n  position: relative;');
    expect(mission).toContain("<MapCenterPin v-if=\"pickingWaypoint && waypointPickMode === 'center'\" />");
    expect(trips).toContain("<MapCenterPin v-if=\"tripPickerOpen && tripPickMode === 'center' && mode === 'trips'\" />");
  });

  it("requires deliberate confirmation for SOS; direct taps, dragging and coordinate fields still work", () => {
    expect(sos).toContain("setPickerMode('direct')");
    expect(sos).toContain("setPickerMode('center')");
    expect(sos).toContain('pickerMode.value === "direct" && !sos.submitting.value');
    expect(sos).toContain('marker.on("dragend", () => {');
    expect(sos).toContain('const point = centerPinPoint(mapInstance.value);');
    expect(sos).toContain('sos.setManualLocation(point.lat, point.lon)');
    expect(sos).toContain('syncPinMarker(false); // A mode switch must not pull the map away');
    expect(sos).toContain('if (pickerMode.value === "center" && !centerConfirmed.value) {');
    expect(sos).toContain('centerConfirmed.value = false;\n    centerPreview.value = null;');
    expect(sos).toContain('sos.setCoordinateInputs(sos.latInput.value, typeof value === "string" ? value : "");');
    expect(sos).toContain('detachPickerEvents?.();');
    expect(sos).toContain("centerPreview.value ? '#sos-center-confirm' : '#sos-pick-center'");
    expect(sos).toContain('mapInstance?.getCanvas().focus({ preventScroll: true })');
  });

  it("routes both mission waypoint methods through the same capacity and validation check", () => {
    expect(mission).toContain('if (waypointPickMode.value !== "direct") return;');
    expect(mission).toContain('addPickedWaypoint(event.lngLat.lat, event.lngLat.lng);');
    expect(mission).toContain('addPickedWaypoint(point.lat, point.lon);');
    expect(mission).toContain('if (!routing.addWaypoint({ lat, lon: normalizedLon }))');
    expect(mission).toContain('if (!navigation.active.value && !pickingWaypoint.value) frameMissionRoute();');
    expect(mission).toContain('map.off("moveend", onPickMoveEnd);');
    expect(mission).toContain('id="mission-confirm-waypoint"');
    expect(mission).toContain('.mission-desk__map-hint.mission-desk__map-hint--center {');
    expect(mission).toContain('width: min(10rem, calc(50% - 2.25rem));');
    expect(mission).toContain('routeMap?.getCanvas().focus({ preventScroll: true })');
    expect(mission).toContain('waypointCenterPreview.value = null;');
  });

  it("retains trip long-press, but never selects a center-mode gesture without confirmation or mission clearance", () => {
    expect(trips).toContain('journey.select({ lat: location.lat, lon: location.lng });');
    expect(trips).toContain('if (tripPickerOpen.value && tripPickMode.value === "center") return;');
    expect(trips).toContain('function confirmTripCenter(): void {');
    expect(trips).toContain('journey.select(point);');
    expect(trips).toContain('missionActive.value || journey.navigating.value || journey.navigationPending.value ||');
    expect(trips).toContain('auth.user.role === "user" && !missionShare.verified');
    expect(trips).toContain('tripCenterPreview.value = centerPinPoint(map.value);');
    expect(trips).toContain('id="map-trip-picker-cancel"');
    expect(trips).toContain('max-width: min(26rem, calc(50% - 2.25rem));');
    expect(trips).toContain('map?.getCanvas().focus({ preventScroll: true })');
    expect(trips).toContain('tripPickerOpen.value = false;\n  tripCenterPreview.value = null;');
  });

  it("compiles the three templates and pin CSS", () => {
    for (const [name, source] of [["SosRequestSheet", sos], ["UserMissionView", mission], ["UserMapView", trips], ["MapCenterPin", pin]]) {
      const { template, styles } = parse(source, { filename: `${name}.vue` }).descriptor;
      expect(compileTemplate({ filename: `${name}.vue`, id: name, source: template!.content }).errors).toEqual([]);
      for (const style of styles) expect(compileStyle({ filename: `${name}.vue`, id: name, source: style.content, scoped: true }).errors).toEqual([]);
    }
  });
});
