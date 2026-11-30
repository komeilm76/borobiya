import { expect, test, type Page } from "@playwright/test";

// Browser-level cascade checks. All private reads are intercepted: these fixtures
// do not require a login, write to a service, or persist credentials/screenshots.
// The existing auth-share.pw.ts remains the separate live-API smoke test.
const requestId = "11111111-1111-4111-8111-111111111111";
const requesterId = "33333333-3333-4333-8333-333333333333";
const timestamp = "2026-10-23T08:00:00.000Z";
const user = (role: "user" | "admin") => ({
  id: "22222222-2222-4222-8222-222222222222", username: `sample_${role}`, role,
  mustCompleteSecurityQuestions: false, isActive: true, avgRating: null, categories: [], createdAt: timestamp
});
const request = {
  id: requestId, requesterId, severity: "high", description: "درخواست کمک فوری در این مکان ثبت شده است.",
  incidentTypeId: "44444444-4444-4444-8444-444444444444",
  location: { lat: 35.7, lon: 51.4, isManual: false }, photoUrl: null, status: "pending",
  cancellationReasonId: null, cancellationCustomText: null, cancelledAt: null, createdAt: timestamp
};
const responder = {
  userId: "55555555-5555-4555-8555-555555555555", username: "rescue_sample",
  distance: 425.7, avgRating: 4.8, categoryName: "امداد کوهستان", lastActiveAt: timestamp,
  position: { lat: 35.701, lon: 51.401 }
};

async function fakeSession(page: Page, role: "user" | "admin"): Promise<void> {
  // Match only API paths, never Vite's /src/api/*.ts modules. Unknown private
  // reads fail closed; no request from this test goes to the real API.
  await page.route(/\/api\/(?:_auth|_user|_admin|_public)\//, async (route) => {
    const path = new URL(route.request().url()).pathname;
    let body: unknown = { error: true, code: "NOT_FOUND", message: "Fixture not provided" };
    if (path.endsWith("/_auth/refresh")) body = { accessToken: `opaque-${role}` };
    else if (path.endsWith("/_user/me")) body = user(role);
    else if (path.endsWith("/_admin/sos/requests")) body = { items: [request], total: 1, page: 1, limit: 100, totalPages: 1 };
    else if (path.endsWith(`/_admin/sos/requests/${requestId}`)) body = { ...request, cancelledBy: null, cancellationReason: null };
    else if (path.endsWith(`/_admin/sos/requests/${requestId}/nearest`)) body = { responders: [responder] };
    else if (path.endsWith(`/_admin/sos/requests/${requestId}/missions`)) body = [];
    const missing = body !== null && typeof body === "object" && "error" in body;
    await route.fulfill({ status: missing ? 404 : 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  // A synthetic admin must not attempt to use real map configuration or tiles.
  await page.route(/\/map-config(?:\?.*)?$/, (route) => route.fulfill({ status: 503, body: "" }));
  await page.route(/\/socket\.io\//, (route) => route.abort());
  await page.routeWebSocket(/\/socket\.io\//, (socket) => socket.close());
}

async function shadow(page: Page, selector: string): Promise<string> {
  return page.locator(selector).first().evaluate((node) => getComputedStyle(node).boxShadow);
}
async function tier(page: Page, name: string): Promise<string> {
  // CSSOM serializes colors and lengths; compare resolved computed values,
  // not raw token strings or a screenshot threshold that depends on the OS.
  return page.evaluate((role) => {
    const probe = document.createElement("div");
    probe.style.boxShadow = `var(--bb-shadow-${role})`;
    document.body.append(probe);
    const value = getComputedStyle(probe).boxShadow;
    probe.remove();
    return value;
  }, name);
}

for (const { width, mode } of [
  { width: 1280, mode: "light" }, { width: 1280, mode: "dark" },
  { width: 390, mode: "light" }, { width: 390, mode: "dark" }
] as const) {
  test.describe(`${mode} elevation at ${width}px`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.addInitScript((theme) => localStorage.setItem("borobiya:theme", theme), mode);
    });

    test("public section and auth composite have one depth boundary each", async ({ page }) => {
      await page.goto("/_public/landing");
      await expect(page.locator(".public-steps")).toBeVisible();
      expect(await shadow(page, ".public-steps")).toBe(await tier(page, "surface"));
      expect(await shadow(page, ".public-steps__list li")).toBe("none");
      expect(await shadow(page, ".public-final .public-button--primary")).toBe("none");
      await page.goto("/_auth/login");
      await expect(page.locator(".app-shell--auth .auth-layout")).toBeVisible();
      expect(await shadow(page, ".app-shell--auth .auth-layout")).toBe(await tier(page, "hero"));
      expect(await shadow(page, ".app-shell--auth .auth-intro")).toBe("none");
      expect(await shadow(page, ".app-shell--auth .auth-card")).toBe("none");
    });

    test("sharing controls elevate only selected, enabled choices", async ({ page }) => {
      await fakeSession(page, "user");
      await page.goto("/_user/location-shares");
      await page.getByRole("button", { name: "اشتراک تازه" }).click();
      await expect(page.locator(".share-dialog__kind-switch")).toBeVisible();
      expect(await shadow(page, ".share-dialog__kind-switch")).toBe(await tier(page, "inset"));
      expect(await shadow(page, ".share-dialog__kind-switch .v-btn--active")).toBe(await tier(page, "item"));
      expect(await shadow(page, ".share-dialog__filter-switch .v-btn--active")).toBe(await tier(page, "item"));
      expect(await shadow(page, ".share-dialog__chip--on")).toBe(await tier(page, "item"));
      expect(await shadow(page, ".share-dialog__chip:not(.share-dialog__chip--on)")).toBe("none");
      await page.emulateMedia({ forcedColors: "active" });
      // The selected control animates its shadow; wait for the CSS transition
      // rather than sampling an intermediate fractional computed value.
      await expect.poll(() => shadow(page, ".share-dialog__kind-switch .v-btn--active")).toBe("none");
      await expect.poll(() => shadow(page, ".share-dialog__chip--on")).toBe("none");
      expect(await page.locator(".share-dialog__kind-switch .v-btn--active").evaluate((node) => getComputedStyle(node).outlineStyle)).not.toBe("none");
    });

    test("dispatch row and edge-attached panel tiers survive the actual CSS cascade", async ({ page }) => {
      await fakeSession(page, "admin");
      await page.goto("/_admin/dispatch");
      const queue = page.locator("#dispatch-sidebar .dispatch-request-row").first();
      await expect(queue).toBeVisible();
      expect(await shadow(page, "#dispatch-sidebar")).toBe(await tier(page, width < 900 ? "sheet" : "rail"));
      const compactShadow = await tier(page, "queue");
      expect(await shadow(page, "#dispatch-sidebar .dispatch-request-row")).toBe(compactShadow);
      const borderWidths = () => queue.evaluate((node) => {
        const style = getComputedStyle(node);
        return [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth];
      });
      expect(await borderWidths()).toEqual(["2px", "2px", "2px", "2px"]);
      await queue.hover();
      await expect.poll(() => shadow(page, "#dispatch-sidebar .dispatch-request-row")).toBe(await tier(page, "item"));
      await queue.click();
      await expect(queue).toHaveClass(/v-list-item--active/);
      expect(await borderWidths()).toEqual(["2px", "2px", "2px", "2px"]);
      await expect.poll(() => shadow(page, "#dispatch-sidebar .dispatch-request-row")).toBe(compactShadow);
      const nearby = page.locator("#dispatch-sidebar .dispatch-responder-row").first();
      await expect(nearby).toBeVisible();
      const resting = await shadow(page, "#dispatch-sidebar .dispatch-responder-row");
      expect(resting).toBe(await tier(page, "item"));
      await nearby.locator(".dispatch-responder-row__select").click();
      await expect(nearby).toHaveClass(/dispatch-responder-row--selected/);
      expect(await shadow(page, "#dispatch-sidebar .dispatch-responder-row--selected")).toBe(resting);
      expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(width);
    });
  });
}
