import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { rescueType, shellTypography } from "./tokens";

const src = fileURLToPath(new URL("../", import.meta.url));
const read = (path: string) => readFileSync(join(src, path), "utf8");
const workspace = read("styles/tailwind.css");

// Style/source checks only. Do not mount .vue components (docs/TASKS.md).
describe("user/admin workspace typography", () => {
  it("caps real page headlines and keeps the shared placeholder in the same scale", () => {
    expect(shellTypography.heroTitle).toBe("clamp(1.65rem, 2.5vw, 2.15rem)");
    expect(shellTypography.heroTitlePhone).toBe("clamp(1.65rem, 5vw, 2rem)");
    expect(workspace).toContain("font-size: var(--bb-shell-font-heroTitle);");
    expect(workspace).toContain("font-size: var(--bb-shell-font-heroTitlePhone);");
    expect(workspace).not.toContain("max-width: 12ch");
    expect(workspace).not.toContain("letter-spacing: -0.045em");
    expect(read("views/_user/UserMissionView.vue")).toContain("clamp(1.65rem, 2.5vw, 2.2rem)");
    expect(read("views/_user/UserRescuerHistoryView.vue")).toContain("font-size: var(--bb-rescue-font-rescuerHero)");
    expect(read("views/_user/UserSosHistoryView.vue")).toContain("font-size: var(--bb-rescue-font-requesterHero)");
    expect(rescueType.sizes.rescuerHero).toBe("clamp(1.55rem,2.5vw,2.15rem)");
    expect(rescueType.sizes.requesterHero).toBe("clamp(1.55rem,2.5vw,2.2rem)");
    const users = read("views/_admin/AdminUsersView.vue");
    expect(users).toContain("clamp(1.5rem, 2.3vw, 1.95rem)");
    expect(users).not.toContain("letter-spacing: -0.035em");
  });

  it("uses the Persian font on all routes while keeping the workspace letter-spacing scoped", () => {
    expect(read("App.vue")).toContain("'app-shell--workspace': !isAuthRoute && !isPublicRoute");
    expect(workspace).toContain(".v-application.app-shell {");
    expect(workspace).toContain(".app-shell :is(.text-h1, .text-h2, .text-h3, .text-h4, .text-h5, .text-h6,");
    expect(workspace).toContain(".app-shell--workspace :is(.text-h5, .text-subtitle-1, .text-subtitle-2, .text-body-2, .text-caption) {\n  letter-spacing: normal !important;");
  });

  it("keeps workspace text at least 0.8rem except reviewed compact dispatch labels and facts", () => {
    const pages = ["views/_user", "views/_admin"];
    const widgets = ["map", "mission", "settings", "sharing", "shell", "sos"].map((group) => `components/${group}`);
    let count = 0;
    let compactDispatchFacts = 0;
    let compactSosHeadings = 0;
    let compactSavedPlaceLabels = 0;
    let compactSavedPlaceCounts = 0;
    for (const directory of [...pages, ...widgets]) {
      for (const name of readdirSync(join(src, directory)).filter((file) => file.endsWith(".vue"))) {
        const path = `${directory}/${name}`;
        const source = read(path);
        for (const match of source.matchAll(/font-size:\s*([\d.]+)rem\b/g)) {
          const isDispatchFacts = path === "views/_admin/AdminDispatchView.vue" && (
            (match.index > source.indexOf('#dispatch-sidebar .dispatch-responder-row__distance {') &&
              match.index < source.indexOf('#dispatch-sidebar .dispatch-responder-row__specialty--missing,')) ||
            (match.index > source.indexOf('#dispatch-sidebar .dispatch-responder-row__meta {') &&
              match.index < source.indexOf('#dispatch-sidebar .dispatch-responder-row__meta > span'))
          );
          // This selected-SOS information panel intentionally uses smaller,
          // explicitly weighted headings; do not widen the exception to other text.
          const isSosHeading = path === "views/_admin/AdminDispatchView.vue" && [
            ".admin-dispatch__detail-body h3 {", ".admin-dispatch__facts dt {"
          ].some((selector) => {
            const start = source.indexOf(selector);
            return start !== -1 && match.index > start && match.index < source.indexOf("}", start);
          });
          const savedPlaceLabelStart = source.indexOf(".trip-picker__place-select > span:last-child {");
          const isCompactSavedPlaceLabel = path === "components/map/TripPointPickerSheet.vue" &&
            savedPlaceLabelStart !== -1 && match.index > savedPlaceLabelStart && match.index < source.indexOf("}", savedPlaceLabelStart);
          const savedPlaceCountStart = source.indexOf(".trip-picker__count {");
          const isCompactSavedPlaceCount = path === "components/map/TripPointPickerSheet.vue" &&
            savedPlaceCountStart !== -1 && match.index > savedPlaceCountStart && match.index < source.indexOf("}", savedPlaceCountStart);
          if (isDispatchFacts) compactDispatchFacts++;
          if (isSosHeading) compactSosHeadings++;
          if (isCompactSavedPlaceLabel) compactSavedPlaceLabels++;
          if (isCompactSavedPlaceCount) compactSavedPlaceCounts++;
          expect(Number(match[1]), `${path}: ${match[0]}`).toBeGreaterThanOrEqual(
            isDispatchFacts || isSosHeading ? 0.75 : isCompactSavedPlaceLabel ? 0.72 : isCompactSavedPlaceCount ? 0.65 : 0.8
          );
          count++;
        }
      }
    }
    expect(compactDispatchFacts).toBe(2); // Only distance and the one-line date/rating; both scale with rem.
    expect(compactSosHeadings).toBe(2); // Incident description and fact labels only.
    expect(compactSavedPlaceLabels).toBe(1); // Compact saved-location labels are intentional.
    expect(compactSavedPlaceCounts).toBe(1); // The saved-location count is a compact numeric badge.
    expect(count).toBeGreaterThan(200);
    const playback = read("components/map/HistoryPlaybackPanel.vue");
    expect(playback).toMatch(/\.history-playback__field input\s*\{[^}]*font-size: 1rem;/);
    expect(read("components/shell/ProposalInboxContent.vue")).toMatch(/\.offers__stat\s*\{[^}]*min-height: 88px;[^}]*font-size: 0.82rem;/);
    // Do not hide map content or shrink the 44px map launchers to fit the larger labels.
    const map = read("views/_user/UserMapView.vue");
    expect(map).toContain("min-height: 44px; height: auto; max-width: 100%;");
    expect(map).toContain("min-width: 44px;");
  });
});
