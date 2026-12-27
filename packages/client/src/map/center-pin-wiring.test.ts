import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileStyle, compileTemplate, parse } from "vue/compiler-sfc";

const sos = readFileSync(new URL("../components/sos/SosRequestSheet.vue", import.meta.url), "utf8");
const mission = readFileSync(new URL("../views/_user/UserMissionView.vue", import.meta.url), "utf8");
const trips = readFileSync(new URL("../views/_user/UserMapView.vue", import.meta.url), "utf8");
const tripPicker = readFileSync(new URL("../components/map/TripPointPickerSheet.vue", import.meta.url), "utf8");
const pin = readFileSync(new URL("../components/map/MapCenterPin.vue", import.meta.url), "utf8");
const controls = readFileSync(new URL("../components/map/MapPointPickerControls.vue", import.meta.url), "utf8");
const selectionPin = readFileSync(new URL("./selection-pin.ts", import.meta.url), "utf8");

describe("two explicit, switchable map point selection modes", () => {
  it("pins a non-interactive marker tip to the actual viewport center in every flow", () => {
    expect(pin).toContain('inset: 0; pointer-events: none');
    expect(pin).toContain("'--map-pin-x': position ? `${position.x}px` : '50%'");
    expect(pin).toContain("'--map-pin-y': position ? `${position.y}px` : '50%'");
    expect(sos).toContain("<MapCenterPin v-if=\"pickerMode === 'center' || (pickerMode === 'direct' && !!directPinPixel)\"");
    expect(sos).toContain(':position="pickerMode === \'direct\' ? directPinPixel : null"');
    expect(sos).toContain('.sos-sheet__map-wrap {\n  position: relative;');
    expect(mission).toContain("<MapCenterPin v-if=\"pickingWaypoint && waypointPickMode === 'center'\" :marker-class=\"mapReady ? markerConstructor : null\" :moving=\"waypointMapMoving\" />");
    expect(trips).toContain("globalPickMode === 'center'");
    expect(trips).toContain(':marker-class="workspaceMarker" :moving="mapMoving" />');
  });

  it("lifts only the fixed pin during camera motion; the center dot and selected coordinate never move", () => {
    expect(pin).toContain("'map-center-pin--moving': moving && !position");
    expect(pin).toContain('<span v-if="!position" class="map-center-pin__dot" />');
    expect(pin).toContain('transform: translate(-50%, calc(-100% + 6.5px));');
    expect(pin).toContain('.map-center-pin--moving .map-center-pin__symbol { transform: translate(-50%, calc(-100% + 6.5px - 20px)); }');
    expect(pin).toContain('transition: transform 160ms ease-out;');
    expect(pin).toContain('.map-center-pin__dot { position: absolute; z-index: 1; left: var(--map-pin-x, 50%); top: var(--map-pin-y, 50%);');
    expect(pin).toContain('pointer-events: none;');
    expect(pin).toContain('@media (prefers-reduced-motion: reduce)');
    expect(pin).toContain('@media (forced-colors: active)');
    for (const [source, name] of [[sos, 'pickerMapMoving'], [mission, 'waypointMapMoving'], [trips, 'mapMoving']] as const) {
      expect(source).toContain(`:moving="${name}"`);
      expect(source).toContain(`${name}.value = true;`);
      expect(source).toContain(`${name}.value = false;`);
    }
    expect(sos).toContain('pickerMapMoving.value = map.isMoving();');
    expect(mission).toContain('waypointMapMoving.value = map.isMoving();');
    expect(trips).toContain('mapMoving.value = instance.isMoving();');
    expect(trips).toContain('mapMoving.value = false;\n  if ((tripPickerOpen.value');
    // Geometry is independent of preview validity: a moving camera may be outside map bounds.
    expect(sos).toContain('if (pickerMode.value !== "center") return;\n    centerConfirmed.value = false;');
    expect(trips).toContain('if (tripPickerOpen.value && tripPickMode.value === "center") tripCenterPreview.value = centerPinPoint(map.value);');
  });

  it("paints the settled marker tip in front of the target dot without moving either anchor", () => {
    const style = parse(pin).descriptor.styles[0]!.content;
    const target = style.match(/:global\(\.map-selection-pin__target\) \{[^}]*\}/)?.[0];
    const symbol = style.match(/\.map-center-pin__symbol \{[^}]*\}/)?.[0];
    const dot = style.match(/\.map-center-pin__dot \{[^}]*\}/)?.[0];
    expect(target).toContain('z-index: 0;');
    expect(dot).toContain('z-index: 1;');
    expect(symbol).toContain('z-index: 2;');
    expect(dot).toContain('left: var(--map-pin-x, 50%); top: var(--map-pin-y, 50%);');
    expect(symbol).toContain('left: var(--map-pin-x, 50%); top: var(--map-pin-y, 50%);');
    expect(symbol).toContain('transform: translate(-50%, calc(-100% + 6.5px));');
    expect(pin).toContain('<span v-if="!position" class="map-center-pin__dot" />');
  });

  it("keeps SOS's draggable and stationary pointers the same color, shape and halo", () => {
    expect(selectionPin).toContain('MAP_SELECTION_PIN_COLOR = "#075e60"');
    expect(sos).toContain('new MarkerClass({ color: MAP_SELECTION_PIN_COLOR, draggable: true, className: "sos-selection-marker" })');
    expect(sos).toContain('marker.getElement().setAttribute("aria-label"');
    expect(sos).toContain('selectionPinPixel(marker.getBoundingClientRect(), wrap.getBoundingClientRect(), wrap)');
    expect(sos).toContain('marker.on("drag", queueDirectPinPixel)');
    expect(sos).toContain('map.on("move", queueDirectPinPixel)');
    expect(sos).toContain('map.off("move", queueDirectPinPixel)');
    expect(pin).toContain(':global(.sos-sheet__map-wrap--direct-pin .sos-selection-marker > svg) { opacity: 0; }');
    expect(pin).toContain(':global(.sos-sheet__map-wrap:has(.sos-selection-marker:focus-visible)');
    expect(pin).toContain('color: MAP_SELECTION_PIN_COLOR,');
    expect(selectionPin).toContain('new MarkerClass({ color: MAP_SELECTION_PIN_COLOR })');
    expect(selectionPin).toContain('svg.cloneNode(true)');
    expect(pin).toContain('cloneSelectionPinSvg(MarkerClass)');
    expect(pin).not.toContain('<svg'); // No hand-drawn approximation or extra overlay shadow.
    expect(pin).not.toContain('filter: drop-shadow');
    expect(pin).toContain(':global(.map-selection-pin__target)');
    expect(pin).toContain('left: var(--map-pin-x, 50%); top: var(--map-pin-y, 50%);');
    expect(pin).toContain('transform: translate(-50%, calc(-100% + 6.5px));'); // 41px native SVG; same map-pixel tip.
    expect(sos).not.toContain('color: "#dc2626"');
  });

  it("requires deliberate confirmation for SOS; direct taps, dragging and coordinate fields still work", () => {
    expect(sos).toContain("setPickerMode('direct')");
    expect(sos).toContain('@mode="setPickerMode"');
    expect(sos).toContain("pickerMode === 'center' && !centerConfirmed");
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
    expect(sos).toContain('canvas.focus({ preventScroll: true })'); // Validation can still focus the actual map.
  });

  it("routes both mission waypoint methods through the same capacity and validation check", () => {
    expect(mission).toContain('if (waypointPickMode.value !== "direct") return;');
    expect(mission).toContain('addPickedWaypoint(event.lngLat.lat, event.lngLat.lng);');
    expect(mission).toContain('addPickedWaypoint(point.lat, point.lon);');
    expect(mission).toContain('if (!routing.addWaypoint({ lat, lon: normalizedLon }))');
    expect(mission).toContain('if (!navigation.active.value && !pickingWaypoint.value) frameMissionRoute();');
    expect(mission).toContain('map.off("moveend", onPickMoveEnd);');
    expect(mission).toContain('id="mission-confirm-waypoint"');
    expect(mission).toContain('@mode="setWaypointPickMode"');
    expect(mission).toContain('max-height: max(7rem, calc(50dvh - 10.5rem');
    expect(mission).not.toContain('focusWaypointMap');
    expect(mission).toContain('waypointCenterPreview.value = null;');
  });

  it("retains trip long-press, but never selects a center-mode gesture without confirmation or mission clearance", () => {
    expect(trips).toContain('journey.select({ lat: location.lat, lon: location.lng });');
    expect(trips).toContain('tripPickerOpen.value && tripPickMode.value === "center") return;');
    expect(trips).toContain('if (isOriginActive) {\n      if (originPickMode.value !== "direct") return;');
    expect(trips).toContain('chooseOrigin({ lat: location.lat, lon: location.lng });');
    expect(trips).toContain('function confirmTripCenter(): void {');
    expect(trips).toContain('applyTripDestination(point);');
    expect(trips).toContain('missionActive.value || journey.navigating.value || journey.navigationPending.value ||');
    expect(trips).toContain('auth.user.role === "user" && !missionShare.verified');
    expect(trips).toContain('tripCenterPreview.value = centerPinPoint(map.value);');
    expect(tripPicker).toContain('id="map-trip-picker-confirm"');
    expect(trips).toContain('@confirm-center="confirmActiveTripCenter"');
    expect(tripPicker).toContain('@click="$emit(\'confirm-center\')"');
    expect(trips).not.toContain('setTripPickMode');
    expect(trips).not.toContain('MapPointPickerControls');
    expect(trips).toContain('top: auto; left: 0; right: 0; bottom: 0; transform: none; z-index: 15;');
    expect(trips).toContain('width: 100%; max-width: none; max-height: min(68dvh, 42rem);');
    expect(trips).not.toContain('@focus-map=');
    expect(trips).toContain('tripPickerOpen.value = false;\n  tripCenterPreview.value = null;');
  });

  it("shares an accessible two-method chooser and separates moving from confirming", () => {
    for (const source of [sos, mission]) expect(source).toContain("<MapPointPickerControls");
    expect(trips).not.toContain("MapPointPickerControls");
    expect(trips).toContain("<TripPointPickerSheet");
    expect(tripPicker).toContain('class="trip-picker__confirm"');
    expect(sos.indexOf('<MapPointPickerControls')).toBeLessThan(sos.indexOf('<MapCanvas'));
    expect(sos).toContain('<template #map>'); // SOS shows the method before the map, then confirmation after it.
    expect(controls.indexOf('<slot name="map" />')).toBeLessThan(controls.indexOf('class="point-picker__center"'));
    expect(trips).toContain('class="user-map-view__pick-mode-btn"');
    expect(controls).toContain(':disabled="!preview || disabled"');
    expect(controls).toContain("$emit('confirm')");
    expect(controls).not.toContain("$emit('focus-map')");
    expect(controls).toContain('dir="ltr" class="point-picker__coordinates"');
    expect(controls).toContain('role="alert"');
    expect(controls).toContain('class="point-picker__methods" role="group" aria-label="روش انتخاب موقعیت"');
    expect(controls).toContain(':aria-pressed="mode === \'center\'"');
    expect(controls).toContain(':aria-pressed="mode === \'direct\'"');
    expect(controls).toContain('@click="$emit(\'mode\', \'center\')"');
    expect(controls).toContain('@click="$emit(\'mode\', \'direct\')"');
    expect(trips).toContain("<TripPointPickerSheet");
    expect(tripPicker).toContain('class="trip-picker__confirm"');
  });

  it("removes the impractical keyboard-movement action without disabling keyboard map navigation", () => {
    const footer = controls.split('<footer v-if="mode === \'center\'"')[1]?.split('</footer>')[0];
    expect(footer).toBeDefined();
    expect(footer?.match(/<button\b/g)).toHaveLength(1);
    expect(footer).toContain(':id="confirmId"');
    expect(controls).toContain('.point-picker__confirm { width: 100%; min-width: 0;');
    for (const obsolete of ['حرکت با صفحه‌کلید', 'mdi-keyboard-outline', 'point-picker__keyboard', 'canFocusMap', 'focus-map']) {
      expect(controls).not.toContain(obsolete);
    }
    for (const source of [sos, mission, trips]) {
      expect(source).not.toContain(':can-focus-map=');
      expect(source).not.toContain('@focus-map=');
    }
    // Do not remove the native focusable canvas or the existing SOS invalid-field focus recovery.
    expect(sos).toContain('function focusCenterPickerMap(): void {');
    expect(sos).toContain('canvas.focus({ preventScroll: true })');
    expect(trips).toContain('<MapCanvas');
  });

  it("compiles the three templates and shared picker CSS", () => {
    for (const [name, source] of [["SosRequestSheet", sos], ["UserMissionView", mission], ["UserMapView", trips], ["MapCenterPin", pin], ["MapPointPickerControls", controls]]) {
      const { template, styles } = parse(source, { filename: `${name}.vue` }).descriptor;
      expect(compileTemplate({ filename: `${name}.vue`, id: name, source: template!.content }).errors).toEqual([]);
      for (const style of styles) expect(compileStyle({ filename: `${name}.vue`, id: name, source: style.content, scoped: true }).errors).toEqual([]);
    }
  });
});
