import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { designTokenStylesheet, rescueColors, shadows } from "./tokens";

// No .vue mounting in this workspace. Pin the actual surface wiring and the shadow cascade:
// Vuetify's elevation-0 class uses !important, so an ordinary scoped box-shadow does not win.
const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("surface depth across light and dark UI", () => {
  it("provides distinct theme-aware surface shadows and a scoped utility that beats elevation-0", () => {
    const tokens = designTokenStylesheet();
    const [light, dark] = tokens.split(":root.dark {");
    expect(light).toMatch(/--bb-shadow-surface: [^;}]*rgba\([^)]*, 0\.[0-9]+\)/);
    expect(dark).toMatch(/--bb-shadow-surface: [^;}]*rgba\([^)]*, 0\.[0-9]+\)/);
    expect(shadows.light.surface).not.toBe(shadows.dark.surface);
    expect(light).toContain(`--bb-shadow-surface: ${shadows.light.surface}`);
    expect(dark).toContain(`--bb-shadow-surface: ${shadows.dark.surface}`);
    const css = source("./tailwind.css");
    expect(css).toMatch(/\.v-card\.bb-surface-card\s*\{\s*box-shadow:\s*var\(--bb-shadow-surface\)\s*!important;/);
    expect(css).not.toMatch(/\.v-card\s*\{[^}]*box-shadow:/); // not dialogs/inset cards
  });

  it("gives previously flat top-level admin tables and share lists an explicit surface tier", () => {
    for (const path of [
      "../views/_admin/AdminIncidentsView.vue",
      "../views/_admin/AdminCategoriesView.vue"
    ]) {
      expect(source(path)).toMatch(/<v-card\s+elevation="0"\s+rounded="xl"\s+class="overflow-hidden bb-surface-card"/);
    }
    expect(source("../components/sharing/ShareLists.vue"))
      .toMatch(/<v-card class="share-lists bb-surface-card bb-motion-rise" elevation="0"/);
    expect(source("../views/_admin/AdminUsersView.vue"))
      .toMatch(/\.admin-users-card\s*\{[^}]*box-shadow:\s*var\(--bb-shadow-surface\)\s*!important;/);
  });

  it("makes device surfaces visible despite Vuetify elevation-0", () => {
    const devices = source("../components/settings/DevicePriorityPanel.vue");
    expect(devices).toMatch(/\.device-priority__card\s*\{[^}]*box-shadow:\s*var\(--bb-shadow-surface\)\s*!important;/);
  });

  it("keeps custom primary panels aligned without raising nested rows and selection rings", () => {
    const mission = source("../views/_user/UserMissionView.vue");
    const proposals = source("../components/shell/ProposalInboxContent.vue");
    const history = source("../views/_user/UserSosHistoryView.vue");
    const rescuer = source("../views/_user/UserRescuerHistoryView.vue");
    for (const [text, selector] of [
      [proposals, ".accepted-map"], [proposals, ".offer-detail"],
      [history, ".history__panel"], [rescuer, ".history__detail"],
      [source("../components/mission/MissionLivePanel.vue"), ".live-panel"],
      [source("../components/mission/MissionTimelinePanel.vue"), ".timeline"]
    ]) {
      expect(text).toContain(`${selector}`);
      expect(text).toMatch(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^}]*box-shadow: var\\(--bb-shadow-surface\\)`));
    }
    // The mission planner now shares the map's elevated floating navigation card;
    // the waypoint and alternative cards remain nested surfaces.
    expect(mission).toMatch(/\.mission-route \{[^}]*border-radius: var\(--bb-radius-card, 24px\);[^}]*\}/);
    expect(mission).toContain('class="mission-route bb-map-navigation-card bb-floating-card"');
    // Open mission information, route, legend and stages all use the same floating widget tier.
    expect(mission).toContain('.mission-desk__card, .mission-desk__empty { border-radius: var(--bb-radius-card, 24px); background: rgba(var(--v-theme-surface), .95); border: 1px solid rgba(var(--v-theme-on-surface), .1); box-shadow: var(--bb-shadow-overlay);');
    expect(mission).toContain('class="mission-desk__map-legend bb-floating-card"');
    expect(mission).toContain('box-shadow: var(--bb-shadow-overlay);');
    expect(proposals).toContain(".offer-card--selected { border-color: #319581; box-shadow: 0 0 0 2px");
    expect(history).toContain(".history__item--selected { border-color: var(--bb-rescue-historyRowSelected); box-shadow: var(--bb-rescue-historyRowSelectedHalo);");
    expect(rescueColors.light.historyRowSelected).toBe("#269b7c");
    expect(rescueColors.light.historyRowSelectedHalo).toContain("0 0 0 2px");
  });
});
