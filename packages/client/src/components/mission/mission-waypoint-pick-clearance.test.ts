import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileStyle, compileTemplate, parse } from "vue/compiler-sfc";

const source = readFileSync(new URL("../../views/_user/UserMissionView.vue", import.meta.url), "utf8");
const { template, styles } = parse(source).descriptor;
const css = styles[0]!.content;
const controls = readFileSync(new URL("../map/MapPointPickerControls.vue", import.meta.url), "utf8");
const pickerCss = parse(controls).descriptor.styles[0]!.content;

// docs/TASKS.md: source/compiled-SFC checks, not mounted Vue components.
describe("waypoint-pick map clearance", () => {
  it("temporarily replaces the stage sheet and launchers with the cancellable map hint", () => {
    expect(source).toContain("'mission-desk--steps-visible': !!desk.activeMission.value && !desk.terminalHold.value && !activeTool && !pickingWaypoint");
    expect(source).toContain('v-if="!desk.terminalHold.value && !pickingWaypoint && (!activeTool || activeTool === \'status\')"');
    expect(source).toContain('v-show="!pickingWaypoint" id="mission-tool-status"');
    expect(source).toContain('v-show="!desk.terminalHold.value && !pickingWaypoint && !activeTool"');
    expect(source).toContain('hasStepsSheet: computed(() => !!desk.activeMission.value && !desk.terminalHold.value && !activeTool.value && !pickingWaypoint.value)');
    expect(source).toContain('if (pickingWaypoint.value) legendOpen.value = false;');
    expect(source).toContain('activeTool.value = pickingWaypoint.value ? null : "route";');
    expect(source).toContain('cancel-id="mission-cancel-waypoint"');
    expect(source).toContain('@cancel="cancelWaypointPick"');
    expect(source).toContain('active: () => props.visible && !!desk.activeMission.value && !desk.terminalHold.value && !pickingWaypoint.value &&');
    expect(source).toContain('() => routing.visible.value, () => desk.terminalHold.value, legendOpen, pickingWaypoint],');
    expect(source).toContain('useSheetHeightVar({');
    expect(source).toContain('variable: "--bb-map-mission-sheet-height"');
  });

  it("makes Cancel a distinct 44px target above SOS on short phones without shrinking the map", () => {
    expect(pickerCss).toContain('width: 44px; height: 44px; border: 0;');
    expect(pickerCss).toContain('.point-picker button:focus-visible {');
    expect(pickerCss).toContain('.point-picker__footer { position: sticky; bottom: 0;');
    expect(css).toContain('.mission-desk--embedded .mission-desk__map-hint,');
    expect(css).toContain('bottom: calc(9.5rem + env(safe-area-inset-bottom, 0px));');
    expect(css).toContain('max-height: max(7rem, calc(50dvh - 10.5rem');
    expect(css).toContain('overflow-y: auto; overscroll-behavior: contain;');
    expect(controls).toContain('class="point-picker__error" role="alert"');
    expect(source).toContain('if (!props.visible || !pickingWaypoint.value || navigation.active.value) return;');
    expect(source).toContain('if (pickingWaypoint.value) { cancelWaypointPick(); return; }');
    expect(compileTemplate({ source: template!.content, filename: "UserMissionView.vue", id: "waypoint-clearance" }).errors).toEqual([]);
    expect(compileStyle({ source: css, filename: "UserMissionView.vue", id: "waypoint-clearance", scoped: true }).errors).toEqual([]);
    expect(compileTemplate({ source: parse(controls).descriptor.template!.content, filename: "MapPointPickerControls.vue", id: "waypoint-picker" }).errors).toEqual([]);
  });
});
