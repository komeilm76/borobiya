import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { designTokenStylesheet, shadows } from "./tokens";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

// Guard the actual reference revision: changing tiers must not silently rewrite
// the recoverable pre-refinement baseline in docs/DESIGN_BASELINE.md.
describe("paired, role-based elevation", () => {
  it("retains the source baseline while generating distinct light and dark tiers", () => {
    const baseline = source("../../../../docs/DESIGN_BASELINE.md");
    expect(baseline).toContain("c1b4f0c");
    expect(baseline).toContain("0 12px 32px rgba(25, 53, 54, 0.10)");
    const [light, dark] = designTokenStylesheet().split(":root.dark {");
    for (const [mode, output] of [["light", light], ["dark", dark]] as const) {
      for (const role of ["surface", "overlay", "hero", "feature", "item"] as const) {
        expect(output).toContain(`--bb-shadow-${role}: ${shadows[mode][role]}`);
        expect(shadows[mode][role]).toContain(", "); // contact and ambient, not one heavy blur
      }
      expect(output).toContain(`--bb-shadow-item-hover: ${shadows[mode].itemHover}`);
      expect(output).toContain(`--bb-shadow-inset: ${shadows[mode].inset}`);
      expect(shadows[mode].inset).toMatch(/^inset /);
    }
    expect(shadows.light.surface).not.toBe(shadows.dark.surface);
    expect(shadows.light.inset).not.toBe(shadows.dark.inset);
  });

  it("uses a recess for inner device details, not for the card or every chip", () => {
    const devices = source("../components/settings/DevicePriorityPanel.vue");
    expect(devices).toMatch(/\.device-priority__card \{[^}]*box-shadow: var\(--bb-shadow-surface\) !important;/);
    expect(devices).toMatch(/\.device-priority__session \{[^}]*box-shadow: var\(--bb-shadow-inset\);/);
    const shared = source("./tailwind.css");
    expect(shared).not.toMatch(/\.v-(?:card|chip|btn)\s*\{[^}]*box-shadow:/);
  });

  it("gives dispatch rows theme-aware depth without doubling the selected edge", () => {
    const dispatch = source("../views/_admin/AdminDispatchView.vue");
    expect(dispatch).toMatch(/#dispatch-sidebar \.dispatch-responder-row \{[^}]*box-shadow: var\(--bb-shadow-item\);/);
    expect(dispatch).toMatch(/#dispatch-sidebar \.dispatch-responder-row--selected \{[^}]*border-color: var\(--bb-color-primary\);[^}]*box-shadow: var\(--bb-shadow-item\);/);
    expect(dispatch).toContain(".dispatch-responder-row:not(.dispatch-responder-row--selected):hover { box-shadow: var(--bb-shadow-item-hover); }");
    expect(dispatch).not.toContain(":root.dark #dispatch-sidebar .dispatch-responder-row) { box-shadow: none !important;");
    expect(dispatch).not.toContain(".dispatch-responder-row--selected::before");
    expect(dispatch).toContain("#dispatch-sidebar .dispatch-responder-row__select:focus-visible {\n  outline: 3px");
    expect(dispatch).toContain("@media (forced-colors: active) {\n  #dispatch-sidebar .dispatch-responder-row { border-color: CanvasText; }");
  });
});
