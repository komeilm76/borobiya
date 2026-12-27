import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { routeRecords } from "./index";

function githubSlug(heading: string): string {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s/g, "-");
}

describe("client route records", () => {
  it("registers the auth, public, user, and admin route groups", () => {
    const paths = new Set(routeRecords.map((route) => route.path));

    expect(paths).toContain("/_public/landing");
    expect(paths).toContain("/_public/health");
    expect(paths).toContain("/_auth/login");
    expect(paths).toContain("/_auth/register");
    expect(paths).toContain("/_auth/forgot-password");
    expect(paths).toContain("/_user/dashboard");
    expect(paths).toContain("/_user/map");
    expect(paths).toContain("/_user/complete-security-questions");
    expect(paths).toContain("/_admin/dashboard");
    expect(paths).toContain("/_admin/users");
    expect(paths).toContain("/_admin/dispatch");
  });

  it("binds auth and onboarding routes to their functional form views", () => {
    for (const path of [
      "/_auth/login",
      "/_auth/register",
      "/_auth/forgot-password",
      "/_user/complete-security-questions"
    ]) {
      expect(routeRecords.find((route) => route.path === path)?.component).toEqual(expect.any(Function));
    }
  });

  it("uses the map as the only user home view and redirects legacy bookmarks", () => {
    expect(routeRecords.find((route) => route.path === "/_user/dashboard")?.redirect).toBe("/_user/map");
    expect(routeRecords.find((route) => route.path === "/_user/proposals")?.component).toBeUndefined();
    expect(routeRecords.find((route) => route.path === "/_user/map")?.component).toEqual(expect.any(Function));
  });

  it("binds the admin users route to the functional user-management view", () => {
    expect(routeRecords.find((route) => route.path === "/_admin/users")?.component).toEqual(expect.any(Function));
  });

  it("uses unique route names and redirects the root to the public landing page", () => {
    const namedRoutes = routeRecords.flatMap((route) => route.name ? [route.name] : []);

    expect(new Set(namedRoutes).size).toBe(namedRoutes.length);
    expect(routeRecords.find((route) => route.path === "/")).toMatchObject({
      redirect: "/_public/landing"
    });
  });

  it("keeps docs/USER_MANUAL.md headings, TOC anchors, and Quick Reference aligned with client routes", () => {
    const manual = readFileSync(new URL("../../../../docs/USER_MANUAL.md", import.meta.url), "utf8");
    const lines = manual.split("\n");

    const headingSlugs = new Set(
      lines
        .filter((line) => /^#{2,3}\s+/.test(line))
        .map((line) => githubSlug(line.replace(/^#{2,3}\s+/, "")))
    );
    const tocAnchors = [...manual.matchAll(/^\d+\.\s+\[[^\]]+\]\(#([^)]+)\)/gm)].map((match) => match[1]!);
    expect(tocAnchors.length).toBeGreaterThanOrEqual(23);
    for (const anchor of tocAnchors) {
      expect(headingSlugs, `TOC anchor #${anchor}`).toContain(anchor);
    }

    for (const plannedSection of [9]) {
      const heading = lines.find((line) => line.startsWith(`## ${plannedSection}. `));
      expect(heading, `section ${plannedSection}`).toMatch(/— Planned$/);
    }
    for (const partialSection of [10, 18])
      expect(lines.find((line) => line.startsWith(`## ${partialSection}. `))).toMatch(/— Partially available$/);
    for (const liveSection of [11, 12, 13, 14, 16, 17, 19, 20, 21]) {
      const heading = lines.find((line) => line.startsWith(`## ${liveSection}. `));
      expect(heading, `section ${liveSection}`).not.toMatch(/— Planned$/);
    }

    const byPath = new Map(routeRecords.map((route) => [route.path, route]));
    const quickRefSection = manual.split("## 23. Quick Reference")[1] ?? "";
    const tableRows = quickRefSection
      .split("\n")
      .filter((line) => line.startsWith("| ") && !line.startsWith("| Action ") && !line.startsWith("|---"));
    expect(tableRows.length).toBeGreaterThan(0);

    for (const row of tableRows) {
      const cells = row.split("|").map((cell) => cell.trim()).filter(Boolean);
      const label = cells[0] ?? "";
      const pathMatch = (cells[1] ?? "").match(/`(\/[^`]+)`/);
      expect(pathMatch, row).not.toBeNull();
      const route = byPath.get(pathMatch![1]!);
      expect(route, `Quick Reference path ${pathMatch![1]}`).toBeDefined();
      const isPlaceholder = String(route?.component ?? "").includes("PlaceholderView.vue");
      expect(/\bplanned\b/i.test(label), `Quick Reference planned label for ${pathMatch![1]}`).toBe(isPlaceholder);
    }
  });

  it("keeps the map manual's Send → Travel → Guidance instructions aligned with the nonmounted route controls", () => {
    const manual = readFileSync(new URL("../../../../docs/USER_MANUAL.md", import.meta.url), "utf8");
    const mapSection = manual.split("## 8. Map Basics")[1]?.split("## 9. ")[0] ?? "";
    const planner = readFileSync(new URL("../components/map/PointRouteSheet.vue", import.meta.url), "utf8");
    const routes = readFileSync(new URL("../components/map/PointRouteChoicesSheet.vue", import.meta.url), "utf8");
    const transport = readFileSync(new URL("../components/map/PointTransportChoicesSheet.vue", import.meta.url), "utf8");
    const mapView = readFileSync(new URL("../views/_user/UserMapView.vue", import.meta.url), "utf8");
    const journey = readFileSync(new URL("../composables/use-point-route.ts", import.meta.url), "utf8");

    for (const label of ["ارسال", "سفر", "شروع سفر", "وسیلهٔ حرکت", "مسیرها"])
      expect(mapSection, `map manual: ${label}`).toContain(`**${label}**`);
    expect(planner).toContain('class="point-route__send" icon="mdi-share-variant"');
    expect(planner).toContain('title="اشتراک‌گذاری مقصد" :disabled="!destinationSharePayload"');
    expect(planner).toContain('@click="showPlan">سفر</v-btn>');
    expect(planner).toContain("@click=\"emit('start')\">{{ !ownPosition ? 'شروع و انتظار برای GPS' : api.manualOrigin.value ? 'شروع راهبری از GPS' : 'شروع سفر' }}</v-btn>");
    expect(mapSection).toContain('**انتخاب مبدأ روی نقشه**');
    expect(mapSection).toContain('**شروع راهبری از GPS**');
    expect(planner).toContain('@click="emit(\'choose-transport\')"');
    expect(planner).toContain('@click="emit(\'choose-route\')"');
    expect(routes).toContain('@click="emit(\'choose\', index)"');
    expect(routes).toContain('@click="emit(\'confirm\')">تأیید مسیر</v-btn>');
    expect(transport).toContain('@click="emit(\'confirm\', selected)">تأیید وسیله</v-btn>');
    expect(routes).toContain('aria-label="تأیید مسیر انتخابی"');
    expect(transport).toContain('aria-label="تأیید وسیلهٔ انتخابی"');
    expect(mapSection).toContain("**تأیید مسیر**");
    expect(mapSection).toContain("**تأیید وسیله**");
    expect(mapSection).toContain("**بازگشت**");
    expect(mapSection).toContain("**ویرایش سفر**");
    expect(mapSection).toContain("**پایان سفر**");
    expect(mapView).toContain("function closeRouteChoices(): void");
    expect(mapView).toContain("function confirmPointRoute(): void");
    expect(mapView).toContain("function confirmTransportChoice(mode: TransportProfile): void");
    expect(mapView).toContain('aria-label="توقف و پایان سفر؛ مقصد و مسیر حذف می‌شود"');
    expect(mapView).toContain('@click="clearPointRoute">پایان سفر</v-btn>');
    expect(journey).toContain("navigationPending.value = !usable;");
    expect(mapSection).toContain('the preview is discarded and a new route is calculated from your real position');
    expect(mapSection).toContain('waits for positioning/routing before following a route');
    expect(mapSection).not.toContain("**جزئیات و وسیلهٔ حرکت**");
    expect(mapSection).not.toContain("tap a card to select it and return to the planner");
  });

  it("keeps sharing-manual route instructions on implemented user pages", () => {
    const manual = readFileSync(new URL("../../../../docs/USER_MANUAL.md", import.meta.url), "utf8");
    const sharingSections = manual.split("## 11. Live Location Sharing")[1]?.split("## 14. ")[0];
    expect(sharingSections).toBeDefined();

    const paths = [...sharingSections!.matchAll(/`(\/_user(?:\/[a-z-]+)?)`/g)].map((match) => match[1]!);
    expect(paths).toContain("/_user/location-shares");
    expect(paths).toContain("/_user/map");
    const registeredPaths = new Set(routeRecords.map((route) => route.path));
    for (const path of paths) {
      expect(registeredPaths.has(path), `Sharing-manual route ${path}`).toBe(true);
    }
  });

  it("exposes desktop and mobile navigation links for user and admin views and allows multipart uploads in nginx", () => {
    const appVue = readFileSync(new URL("../App.vue", import.meta.url), "utf8");
    for (const target of [
      "/_admin/users",
      "/_admin/categories",
      "/_admin/incidents",
      "/_user/map",
      "/_user/mission-history",
      "/_user/location-shares",
      "/_user/devices",
      "d-xxl-none"
    ]) {
      expect(appVue).toContain(target);
    }

    const nginx = readFileSync(new URL("../../../../nginx.conf", import.meta.url), "utf8");
    expect(nginx).toContain("client_max_body_size 10m;");
  });
});
