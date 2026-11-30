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
      expect(output).toContain(`--bb-shadow-queue: ${shadows[mode].queue}`);
      expect(shadows[mode].queue).not.toBe(shadows[mode].item);
      expect(output).toContain(`--bb-shadow-inset: ${shadows[mode].inset}`);
      expect(output).toContain(`--bb-shadow-rail: ${shadows[mode].rail}`);
      expect(output).toContain(`--bb-shadow-sheet: ${shadows[mode].sheet}`);
      expect(shadows[mode].inset).toMatch(/^inset /);
      expect(shadows[mode].rail).toMatch(/^-[0-9]+px 0 /);
      expect(shadows[mode].sheet).toMatch(/^0 -[0-9]+px /);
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

  it("keeps raised SOS rows and recessed replacement notices in the pinned rail", () => {
    const dispatch = source("../views/_admin/AdminDispatchView.vue");
    const rail = dispatch.slice(dispatch.indexOf("/* Dispatch rail: one calm surface"));
    // A later override used to undo the queue's shadow completely.
    const rowRules = [...rail.matchAll(/#dispatch-sidebar \.dispatch-request-row \{([^}]*)\}/g)];
    expect(rowRules.length).toBe(2);
    const shadowRules = rowRules.filter(([, body]) => body?.includes("box-shadow:"));
    expect(shadowRules.length).toBe(1);
    for (const [, body] of shadowRules) expect(body).toContain("box-shadow: var(--bb-shadow-queue);");
    expect(rail).toContain("#dispatch-sidebar .dispatch-request-row:not(.v-list-item--active):hover { box-shadow: var(--bb-shadow-item); }");
    expect(rail).toContain(".dispatch-responder-row:not(.dispatch-responder-row--selected):hover { box-shadow: var(--bb-shadow-item-hover); }");
    expect(dispatch).toContain("border: 2px solid color-mix(in srgb, var(--bb-color-outline) 28%, transparent);");
    expect(dispatch).toContain("#dispatch-sidebar .dispatch-request-row.v-list-item--active {\n  border-color: var(--bb-color-primary);");
    expect(dispatch).toContain("#dispatch-sidebar .dispatch-request-row.v-list-item--active::before { opacity: 0 !important; }");
    expect(dispatch).toMatch(/#dispatch-sidebar \.dispatch-replacement \{[^}]*box-shadow: var\(--bb-shadow-inset\);/);
    expect(rail).toMatch(/#dispatch-sidebar\.admin-dispatch__sidebar \{[^}]*box-shadow: var\(--bb-shadow-rail\);/);
    expect(rail).toContain("border-radius: 1.15rem 1.15rem 0 0; box-shadow: var(--bb-shadow-sheet);");
    // The full-screen incident card is intentionally flattened inside its panel.
    expect(dispatch).toContain(".admin-dispatch__incident-panel #dispatch-incident {\n  border: 0 !important; border-radius: 0 !important; box-shadow: none !important;");
  });

  it("elevates only active, enabled sharing choices within inset control wells", () => {
    const dialog = source("../components/sharing/ShareDialog.vue");
    for (const selector of ["filter-switch", "kind-switch", "scales"]) {
      expect(dialog).toMatch(new RegExp(`\\.share-dialog__${selector}(?:\\.v-btn-group)? \\{[^}]*box-shadow: var\\(--bb-shadow-inset\\);`));
    }
    expect(dialog).not.toContain("0 2px 9px rgba(var(--v-theme-primary), .12)");
    expect(dialog).toContain(".share-dialog__chip--on:not(:disabled) { box-shadow: var(--bb-shadow-item); }");
    expect(dialog).toContain(".share-dialog__scales button.share-dialog__scale--on:not(:disabled) { box-shadow: var(--bb-shadow-item); }");
    expect(dialog).toContain(".share-dialog__kind-switch :deep(.v-btn--active:not(:disabled)) { box-shadow: var(--bb-shadow-item); }");
    expect(dialog).toContain(".share-dialog__filter-switch :deep(.v-btn--active:not(:disabled)) { box-shadow: var(--bb-shadow-item); }");
    expect(dialog).toContain(".share-dialog__chip:focus-visible {\n  outline:");
    expect(dialog).toContain(".share-dialog__chip--on, .share-dialog__ongoing--on,");
    expect(dialog).toContain("outline: 2px solid Highlight; outline-offset: -2px; box-shadow: none !important;");
  });

  it("lifts the standalone public steps section, not its nested steps or contrasting final CTA", () => {
    const css = source("./public.css");
    expect(css).toMatch(/\.public-steps \{[^}]*border: 1px solid var\(--bb-detail-publicValueEdge\);[^}]*box-shadow: var\(--bb-shadow-surface\);/);
    expect(css).toContain(".public-final .public-button--primary { flex: 0 0 auto; color: var(--bb-detail-publicFinalButtonInk); background: var(--bb-detail-publicFinalButtonFill); box-shadow: none; }");
    expect(css).not.toMatch(/\.public-steps__list li \{[^}]*box-shadow:/);
  });

  it("gives dispatch responder rows theme-aware depth without doubling the selected edge", () => {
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
