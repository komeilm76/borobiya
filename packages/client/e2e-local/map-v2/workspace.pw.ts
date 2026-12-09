import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const owner = "11111111-1111-4111-8111-111111111111";
const user = { id: owner, username: "maptester", role: "user", mustCompleteSecurityQuestions: false };
const accessToken = `${Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url")}.${Buffer.from(JSON.stringify({ sub: owner,
  sessionId: "55555555-5555-4555-8555-555555555555", exp: 2100000000 })).toString("base64url")}.ui-fixture`;
const companionIds = ["66666666-6666-4666-8666-666666666666", "77777777-7777-4777-8777-777777777777"];
function companionShares(kind: "group" | "far" | "single" | "outside") {
  return { owned: [], sharedWithMe: (kind === "group" ? companionIds : [companionIds[0]!]).map((id, index) => ({
    id, ownerId: id, targetUserId: owner, mode: "permanent", expiresAt: null, isRevoked: false, priorityDeviceId: null, note: null,
    createdAt: "2026-12-06T00:00:00.000Z", owner: { id, username: index ? "همراه دوم" : "همراه اول",
      lastLocation: kind === "outside" ? { lat: 36.1, lon: 52.5 } : kind === "far" ? { lat: 35.88, lon: 51.68 } : { lat: 35.7, lon: 51.35 } }
  })) };
}
async function spaPush(page: Page, path: string) {
  // Only seed real SPA history; assertions and privacy interactions use the mounted UI.
  await page.evaluate(async path => {
    const host = document.getElementById("app") as HTMLElement & { __vue_app__: { config: { globalProperties: { $router: { isReady: () => Promise<void>; push: (path: string) => Promise<unknown> } } } } };
    await host.__vue_app__.config.globalProperties.$router.isReady();
    await host.__vue_app__.config.globalProperties.$router.push(path);
  }, path);
}
const emptyPage = { items: [], total: 0, page: 1, limit: 20, totalPages: 0 };
const missionId = "22222222-2222-4222-8222-222222222222";
const offerId = "33333333-3333-4333-8333-333333333333";
const incident = { lat: 35.75, lon: 51.45 };
const mission = { id: missionId, sosRequestId: offerId, rescuerId: owner, requesterId: offerId, status: "pending",
  cancelledBy: null, cancellationReasonId: null, cancellationCustomText: null, cancelledAt: null,
  createdAt: "2026-12-06T00:00:00.000Z", updatedAt: "2026-12-06T00:00:00.000Z" };
const offer = { id: offerId, sosRequestId: missionId, rescuerId: owner, status: "pending", createdAt: "2026-12-06T00:00:00.000Z",
  details: { incidentTypeName: "پیشنهاد آزمایشی", requesterName: "requester", sosRequest: { severity: "medium", description: "درخواست کمک آزمایشی",
    location: { ...incident, isManual: true }, photoUrl: null, createdAt: "2026-12-06T00:00:00.000Z" } } };
async function interceptServices(page: Page, verified = true, options: { mission?: boolean; offers?: boolean; companions?: "group" | "far" | "single" | "outside" } = {}) {
  let assigned = !!options.mission;
  await page.routeWebSocket("**/api/socket.io/**", socket => socket.close());
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (!path.startsWith("/api/")) return route.continue();
    let json: unknown = [];
    if (path.endsWith("/_auth/refresh")) json = { accessToken };
    else if (path.endsWith("/_user/me")) json = { ...user, isActive: true, avgRating: null, categories: [], createdAt: "2026-01-01T00:00:00.000Z" };
    else if (path.endsWith("/_user/sos/missions")) {
      if (!verified) return route.fulfill({ status: 503, json: { error: true, code: "UNAVAILABLE", message: "offline" } });
      json = assigned ? { ...emptyPage, items: [mission], total: 1, totalPages: 1 } : emptyPage;
    }
    else if (path.endsWith(`/proposals/${offerId}/accept`)) { assigned = true; json = { missionId }; }
    else if (path.includes("/proposals")) json = options.offers && !assigned ? { ...emptyPage, items: [offer], total: 1, totalPages: 1 } : emptyPage;
    else if (path.endsWith(`/missions/${missionId}/navigation`)) json = { missionId, incident };
    else if (path.endsWith("/_user/users/search")) json = emptyPage;
    else if (path.endsWith("/location/shares")) json = options.companions ? companionShares(options.companions) : { owned: [], sharedWithMe: [] };
    else if (path.endsWith("/location/history/shares")) json = { owned: [], sharedWithMe: [] };
    else if (path.endsWith("/location/history")) json = { points: [], totalPoints: 0 };
    else if (path.endsWith("/trip")) json = { active: false };
    else if (path.includes("socket.io")) return route.fulfill({ status: 503, body: "realtime unavailable in UI fixture" });
    return route.fulfill({ json });
  });
  await page.route("**/map-config", route => route.fulfill({ json: { region: "tehran", bbox: [51, 35.5, 51.7, 35.9], minZoom: 8, maxZoom: 18, dataVersion: "ui-fixture" } }));
  await page.route("**/map/style/**", route => route.fulfill({ json: { version: 8, sources: {}, layers: [{ id: "background", type: "background", paint: { "background-color": "#e8efec" } }] } }));
  await page.route("**/route", route => {
    const body = route.request().postDataJSON() as { from: { lat: number; lon: number }; to: { lat: number; lon: number }; profile: string };
    const number = (input: number) => { let n = input < 0 ? ~(input << 1) : input << 1; let result = "";
      while (n >= 0x20) { result += String.fromCharCode((0x20 | (n & 0x1f)) + 63); n >>= 5; } return result + String.fromCharCode(n + 63); };
    const lat = Math.round(body.from.lat * 1e5), lon = Math.round(body.from.lon * 1e5);
    const polyline = number(lat) + number(lon) + number(Math.round(body.to.lat * 1e5) - lat) + number(Math.round(body.to.lon * 1e5) - lon);
    return route.fulfill({ json: { profile: body.profile, routes: [{ polyline, distance_m: 2000, duration_s: 300 }, { polyline, distance_m: 2500, duration_s: 400 }], waypoints: [] } });
  });
  await page.route("**/reverse?**", route => route.fulfill({ json: { type: "FeatureCollection", features: [] } }));
  await page.route("**/geocode?**", route => route.fulfill({ json: { type: "FeatureCollection", features: [
    { type: "Feature", geometry: { type: "Point", coordinates: options.mission ? [51.4501, 35.7501] : [51.4, 35.7] }, properties: { name: "پارک نمونه", city: "تهران", osm_id: 1, osm_type: "N", osm_key: "leisure", osm_value: "park" } }
  ] } }));
}

test("new route has one persistent map, compact navigation, SOS and original menu", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  await interceptServices(page); await page.goto("/_user/map_v2");
  await expect(page.locator("#v2-confirm-point")).toBeEnabled();
  await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "باز کردن فهرست برنامه" })).toBeVisible();
  await expect(page.locator(".map-proposal__launcher")).toHaveCount(0);
  await page.locator("#v2-section-missions").click();
  await expect(page).toHaveURL(/tab=missions/);
  await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
  await page.locator("#v2-section-trips").click();
  await expect(page.getByRole("heading", { name: "از کجا حرکت می‌کنید؟" })).toBeVisible();
  await page.locator("#v2-sos").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(errors).toEqual([]);
});

test("origin selection, back and step-aware search execute without granting GPS", async ({ page }) => {
  await interceptServices(page); await page.goto("/_user/map_v2");
  await page.locator("#v2-confirm-point").click();
  await expect(page.getByRole("heading", { name: "کجا می‌خواهید بروید؟" })).toBeVisible();
  await page.getByRole("button", { name: "بازگشت به انتخاب مبدأ" }).click();
  await page.getByRole("button", { name: "جست‌وجوی مکان یا آدرس" }).click();
  await page.getByRole("textbox", { name: "نام مکان یا خیابان" }).fill("پارک");
  await page.getByRole("button", { name: /پارک نمونه/ }).click();
  await expect(page.getByRole("heading", { name: "کجا می‌خواهید بروید؟" })).toBeVisible();
  await expect(page.locator(".v2-map-marker[data-kind=origin]")).toHaveCount(1);
});

test("unknown assignment permits browsing but prevents new routes", async ({ page }) => {
  await interceptServices(page, false); await page.goto("/_user/map_v2");
  await expect(page.getByText(/وضعیت مأموریت هنوز تأیید نشده؛/)).toBeVisible();
  await expect(page.locator("#v2-confirm-point")).toHaveCount(0);
  await expect(page.locator("#v2-section-history")).toBeDisabled();
  await expect(page.locator("#v2-section-sharing")).toBeEnabled();
});

for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 568 }, { width: 844, height: 390 }]) {
  test(`layout keeps dock and picker inside ${viewport.width}x${viewport.height}, dark and reduced motion`, async ({ page }) => {
    await page.setViewportSize(viewport); await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await interceptServices(page); await page.goto("/_user/map_v2");
    await expect(page.locator("#v2-confirm-point")).toBeEnabled();
    const boxes = await page.locator(".workspace-dock, .v2-trip-picker, .map-sidebar__menu-button").evaluateAll(elements => elements.map(element => {
      const r = element.getBoundingClientRect(); return { x: r.x, y: r.y, right: r.right, bottom: r.bottom };
    }));
    for (const box of boxes) { expect(box.x).toBeGreaterThanOrEqual(0); expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(viewport.width); expect(box.bottom).toBeLessThanOrEqual(viewport.height); }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const pinObscured = await page.evaluate(() => {
      const pin = document.querySelector<HTMLElement>(".map-center-pin")!;
      const x = parseFloat(pin.style.getPropertyValue("--map-pin-x")), y = parseFloat(pin.style.getPropertyValue("--map-pin-y"));
      const panel = document.querySelector(".v2-trip-picker")!.getBoundingClientRect();
      return x >= panel.left && x <= panel.right && y >= panel.top && y <= panel.bottom;
    });
    expect(pinObscured).toBe(false);
  });
}


test("manual trip planning, alternatives, transport and pending GPS guidance are operational", async ({ page }) => {
  await interceptServices(page); await page.goto("/_user/map_v2");
  await page.locator("#v2-confirm-point").click();
  await page.getByRole("button", { name: "جست‌وجوی مکان یا آدرس" }).click();
  await page.getByRole("textbox", { name: "نام مکان یا خیابان" }).fill("پارک");
  await page.getByRole("button", { name: /پارک نمونه/ }).click();
  await page.getByRole("button", { name: "سفر", exact: true }).click();
  await expect(page.getByText("۲ کیلومتر", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /انتخاب مسیر دیگر/ }).click();
  await page.getByRole("button", { name: /مسیر ۲ مسیر جایگزین/ }).click();
  await page.getByRole("button", { name: "تأیید مسیر انتخابی", exact: true }).click();
  await expect(page.getByText("۲٫۵ کیلومتر", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /انتخاب وسیلهٔ دیگر/ }).click();
  await page.getByRole("button", { name: "پیاده", exact: true }).click();
  await page.getByRole("button", { name: "تأیید وسیلهٔ انتخابی" }).click();
  await page.getByRole("button", { name: "شروع و انتظار برای GPS" }).click();
  await expect(page.getByRole("region", { name: "راهبری سفر" })).toBeVisible();
  await expect(page.locator("#v2-section-missions")).toBeDisabled();
  await expect(page.locator("#v2-section-sharing")).toBeEnabled();
  await page.getByRole("button", { name: "پایان سفر", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "پایان سفر", exact: true }).click();
  await expect(page.locator("#v2-confirm-point")).toBeEnabled();
  await expect(page.locator(".v2-map-marker[data-kind=destination]")).toHaveCount(0);
});


test("saved-place create, rename and confirmed deletion persist through the real controls", async ({ page }) => {
  await interceptServices(page); await page.goto("/_user/map_v2");
  await expect(page.locator("#v2-confirm-point")).toBeEnabled();
  await page.locator(".v2-saved-places summary").click();
  await page.getByRole("button", { name: "ذخیرهٔ نقطهٔ زیر پین" }).click();
  await page.getByRole("textbox", { name: "نام مکان" }).fill("خانه");
  await page.getByRole("button", { name: "ذخیره", exact: true }).click();
  await page.getByRole("button", { name: "تغییر نام خانه" }).click();
  await page.getByRole("textbox", { name: "نام مکان" }).fill("محل کار");
  await page.getByRole("button", { name: "ذخیره", exact: true }).click();
  await expect(page.getByRole("button", { name: "محل کار", exact: true })).toBeVisible();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? "[]")[0]?.label, `borobiya:saved-places:${owner}`)).toBe("محل کار");
  await page.getByRole("button", { name: "حذف محل کار" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "حذف مکان", exact: true }).click();
  await expect(page.getByRole("button", { name: "محل کار", exact: true })).toHaveCount(0);
});

test("search results are actionable on the map, not just listed in a dialog", async ({ page }) => {
  await interceptServices(page); await page.goto("/_user/map_v2");
  await page.getByRole("button", { name: "جست‌وجوی مکان یا آدرس" }).click();
  await page.getByRole("button", { name: "تمام نقشه", exact: true }).click();
  await page.getByRole("textbox", { name: "نام مکان یا خیابان" }).fill("پارک");
  await page.getByRole("button", { name: "نمایش نتایج روی نقشه" }).click();
  await page.locator('.v2-map-marker[data-kind=search]').click();
  await expect(page.getByRole("heading", { name: "کجا می‌خواهید بروید؟" })).toBeVisible();
});

test("sharing and history open, close, and return focus without replacing the canvas", async ({ page }) => {
  await interceptServices(page); await page.goto("/_user/map_v2");
  await expect(page.locator("#v2-confirm-point")).toBeEnabled();
  for (const section of ["sharing", "history"]) {
    await page.locator(`#v2-section-${section}`).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: "بازگشت به نقشه", exact: true }).click();
    await expect(page.locator(`#v2-section-${section}`)).toBeFocused();
    await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
  }
});


test("a held canvas point selects only the origin, not a second destination on release", async ({ page }) => {
  await interceptServices(page); await page.goto("/_user/map_v2");
  await expect(page.locator("#v2-confirm-point")).toBeEnabled();
  await page.getByRole("button", { name: "لمس نقشه", exact: true }).click();
  await page.mouse.move(620, 350); await page.mouse.down();
  await expect(page.getByRole("heading", { name: "کجا می‌خواهید بروید؟" })).toBeVisible();
  await page.mouse.up();
  await expect(page.locator(".v2-map-marker[data-kind=origin]")).toHaveCount(1);
  await expect(page.locator(".v2-map-marker[data-kind=destination]")).toHaveCount(0);
  await page.locator("#v2-section-sharing").click();
  await expect(page.locator(".v2-map-marker[data-kind=origin]")).toHaveCount(0);
});

for (const width of [1280, 390]) {
test(`offer deep links retain exact selection and V2 at width ${width}`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 });
  await interceptServices(page, true, { offers: true });
  await page.goto(`/_user/map_v2?offer=${offerId}&custom=keep`);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "بررسی پیشنهاد مأموریت" })).toBeVisible();
  await expect(dialog.locator(`[data-offer-id="${offerId}"]`)).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByRole("region", { name: "جزئیات پیشنهاد انتخاب‌شده" })).toBeVisible();
  await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
  await dialog.getByRole("button", { name: "بستن پیشنهادهای مأموریت" }).click();
  await expect(page).toHaveURL(/map_v2\?custom=keep$/);
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("#v2-section-trips")).toBeFocused();
});
}

for (const id of ["bad-link", "44444444-4444-4444-8444-444444444444"]) {
  test(`unavailable offer ${id} cannot silently select an unrelated offer`, async ({ page }) => {
    await interceptServices(page, true, { offers: true }); await page.goto(`/_user/map_v2?offer=${id}`);
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("alert")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "بررسی پذیرش این مأموریت" })).toHaveCount(0);
    await dialog.getByRole("button", { name: "نمایش فهرست پیشنهادها" }).click();
    await expect(page).toHaveURL(/inbox=1/);
    await expect(dialog.locator(`[data-offer-id="${offerId}"]`)).toBeVisible();
  });
}

test("an active trip is ended only after explicit offer acceptance within V2", async ({ page }) => {
  await interceptServices(page, true, { offers: true }); await page.goto("/_user/map_v2");
  await page.locator("#v2-confirm-point").click();
  await page.getByRole("button", { name: "جست‌وجوی مکان یا آدرس" }).click();
  await page.getByRole("textbox", { name: "نام مکان یا خیابان" }).fill("پارک");
  await page.getByRole("button", { name: /پارک نمونه/ }).click();
  await page.getByRole("button", { name: "سفر", exact: true }).click();
  await page.getByRole("button", { name: "شروع و انتظار برای GPS" }).click();
  await expect(page.getByRole("region", { name: "راهبری سفر" })).toBeVisible();
  // A query-only entry must keep the mounted trip bridge alive.
  await page.evaluate(id => { history.pushState({}, "", `?offer=${id}`); dispatchEvent(new PopStateEvent("popstate", { state: history.state })); }, offerId);
  const review = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: "بررسی پیشنهاد مأموریت" }) });
  await review.getByRole("button", { name: "بررسی پذیرش این مأموریت" }).click();
  const consent = page.getByRole("dialog").filter({ hasText: "پایان سفر فعلی و شروع مأموریت" });
  await expect(consent).toBeVisible();
  await expect(page.getByRole("region", { name: "راهبری سفر" })).toBeVisible();
  await consent.getByRole("button", { name: "بله، می‌پذیرم" }).click();
  await expect(page).toHaveURL(/map_v2.*tab=missions/);
  await expect(page.getByRole("region", { name: "راهبری سفر" })).toHaveCount(0);
  await expect(page.locator("#mission-workspace")).toBeVisible();
  await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
});

test("mission search needs second consent and adds a stop while keeping the incident fixed", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  await interceptServices(page, true, { mission: true }); await page.goto("/_user/map_v2?tab=missions");
  const search = page.getByRole("button", { name: "جست‌وجوی ایستگاه مأموریت" });
  await expect(search).toBeEnabled();
  const find = async () => {
    await search.click(); await page.getByRole("textbox", { name: "نام مکان یا خیابان" }).fill("پارک");
    await page.getByRole("button", { name: /پارک نمونه/ }).click();
  };
  await find();
  let consent = page.getByRole("dialog"); await expect(consent.getByText(/فقط یک ایستگاه میانی/)).toBeVisible();
  await consent.getByRole("button", { name: "انصراف", exact: true }).click();
  await expect(search).toBeFocused();
  await search.click(); await page.getByRole("textbox", { name: "نام مکان یا خیابان" }).fill("پارک");
  await page.getByRole("button", { name: "نمایش نتایج روی نقشه", exact: true }).click();
  await page.getByRole("button", { name: "پارک نمونه", exact: true }).click();
  await expect(page.locator(".v2-map-marker[data-kind=search]")).toHaveCount(0);
  consent = page.getByRole("dialog"); await consent.getByRole("button", { name: "افزودن ایستگاه میانی" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.locator(".mission-route__route-details > summary").click();
  await expect(page.getByRole("button", { name: "ویرایش ایستگاه‌ها؛ ۱ مورد" })).toBeVisible();
  await page.getByRole("button", { name: "ویرایش ایستگاه‌ها؛ ۱ مورد" }).click();
  await expect(page.locator(".mission-route__stop-list")).toContainText("35.75010, 51.45010");
  await expect(page.locator(".v2-map-marker[data-kind=destination]")).toHaveCount(0);
  await page.getByRole("button", { name: "بازگشت به برنامهٔ سفر" }).click();
  await page.locator(".mission-route__route-details > summary").click();
  await page.locator(".mission-route__advanced summary").click();
  await expect(page.locator(".mission-route__endpoint").filter({ hasText: "محل حادثه" })).toContainText("35.75000, 51.45000");
  expect(errors).toEqual([]);
});


for (const width of [1280, 390]) {
  test(`companion groups expose each authorized identity and restore focus at width ${width}`, async ({ page }) => {
    const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
    await page.setViewportSize({ width, height: 844 });
    if (width === 390) await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await interceptServices(page, true, { companions: "group" }); await page.goto("/_user/map_v2?tab=sharing");
    await page.getByRole("dialog", { name: "همراهان", exact: true }).getByRole("button", { name: "بازگشت به نقشه" }).click();
    const group = page.getByRole("button", { name: "انتخاب از ۲ همراه نزدیک هم", exact: true });
    await expect(group).toBeVisible();
    const box = await group.boundingBox(); expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    await group.click();
    const choices = page.getByRole("dialog", { name: "انتخاب همراهان نزدیک هم" });
    await page.keyboard.press("Escape"); await expect(group).toBeFocused(); await group.click();
    await choices.getByText("همراه دوم", { exact: true }).click();
    const detail = page.locator("#companion-detail-sheet");
    await expect(detail).toContainText("همراه دوم"); await expect(detail).toContainText("موقعیت قدیمی یا بدون زمان");
    await page.getByRole("button", { name: "بستن اطلاعات همراه" }).click(); await expect(group).toBeFocused();
    await page.getByRole("button", { name: "باز کردن همراهان" }).click();
    await page.getByRole("checkbox", { name: "نمایش همراهان روی نقشه" }).uncheck();
    await page.getByRole("dialog", { name: "همراهان", exact: true }).getByRole("button", { name: "بازگشت به نقشه" }).click();
    await expect(group).toHaveCount(0); await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
    expect(errors).toEqual([]);
  });
}

test("offscreen companion cues are keyboard camera actions, not misplaced live pins", async ({ page }) => {
  await interceptServices(page, true, { companions: "far" }); await page.goto("/_user/map_v2?tab=sharing");
  await page.getByRole("dialog", { name: "همراهان", exact: true }).getByRole("button", { name: "بازگشت به نقشه" }).click();
  const cue = page.locator(".v2-companions__control[data-edge]");
  await expect(cue).toHaveCount(1); await expect(cue).toContainText("نمایش در قاب آزاد نقشه");
  await cue.focus(); await page.keyboard.press("Enter");
  const marker = page.locator(`.v2-companions__control[data-peer-id="${companionIds[0]}"]:not([data-edge])`);
  await expect(marker).toBeVisible(); await expect(page.locator("#companion-detail-sheet")).toHaveCount(0);
  await marker.click(); await expect(page.locator("#companion-detail-sheet")).toContainText("35.880000, 51.680000");
  await page.keyboard.press("Escape");
  await expect(marker).toBeFocused();
});

test("Back dismisses the share form before the companion list, then allows section history", async ({ page }) => {
  await interceptServices(page); await page.goto("/_user/map_v2"); await expect(page.locator("#v2-confirm-point")).toBeEnabled();
  await spaPush(page, "/_user/map_v2?tab=sharing");
  await page.getByRole("button", { name: "اشتراک موقعیت", exact: true }).click();
  await expect(page.getByRole("heading", { name: "اشتراک موقعیت", exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "اشتراک موقعیت", exact: true })).toHaveCount(0);
  await expect(page).toHaveURL(/tab=sharing/);
  await expect(page.getByRole("dialog", { name: "همراهان", exact: true })).toBeVisible();
  await expect(page.locator("#map-share-location-button")).toBeFocused();
  await page.goBack(); await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/tab=sharing/); await expect(page.locator("#v2-section-sharing")).toBeFocused();
  await page.goBack(); await expect(page).toHaveURL(/map_v2$/); await expect(page.locator("#v2-confirm-point")).toBeEnabled();
});

test("Back closes a companion detail before leaving the map route", async ({ page }) => {
  await interceptServices(page, true, { companions: "single" }); await page.goto("/_user/map_v2");
  await expect(page.locator("#v2-confirm-point")).toBeEnabled(); await spaPush(page, "/_user/sos-history");
  await spaPush(page, "/_user/map_v2?tab=sharing");
  await page.getByRole("dialog", { name: "همراهان", exact: true }).getByRole("button", { name: "بازگشت به نقشه" }).click();
  const marker = page.getByRole("button", { name: "اطلاعات همراه همراه اول؛ موقعیت قدیمی یا بدون زمان", exact: true });
  await marker.click(); await expect(page.locator("#companion-detail-sheet")).toBeVisible();
  await page.goBack(); await expect(page.locator("#companion-detail-sheet")).toHaveCount(0);
  await expect(page).toHaveURL(/map_v2\?tab=sharing/); await expect(marker).toBeFocused();
  await page.goBack(); await expect(page).toHaveURL(/sos-history$/);
});

test("periodic share verification removes revoked markers and private detail", async ({ page }) => {
  await page.clock.install(); await interceptServices(page, true, { companions: "single" }); await page.goto("/_user/map_v2?tab=sharing");
  await page.getByRole("dialog", { name: "همراهان", exact: true }).getByRole("button", { name: "بازگشت به نقشه" }).click();
  await page.getByRole("button", { name: "اطلاعات همراه همراه اول؛ موقعیت قدیمی یا بدون زمان", exact: true }).click();
  await expect(page.locator("#companion-detail-sheet")).toBeVisible();
  await page.route("**/api/_user/location/shares", route => route.fulfill({ json: { owned: [], sharedWithMe: [] } }));
  await page.clock.fastForward(65_000);
  await expect(page.locator("#companion-detail-sheet")).toHaveCount(0);
  await expect(page.locator(".v2-companions__control")).toHaveCount(0);
  await expect(page.locator("#v2-section-sharing")).toBeFocused();
});


test("companions outside installed coverage open details instead of an impossible camera action", async ({ page }) => {
  await interceptServices(page, true, { companions: "outside" }); await page.goto("/_user/map_v2?tab=sharing");
  await page.getByRole("dialog", { name: "همراهان", exact: true }).getByRole("button", { name: "بازگشت به نقشه" }).click();
  const cue = page.getByRole("button", { name: /اطلاعات همراه همراه اول؛ بیرون از محدودهٔ نقشهٔ نصب‌شده/ });
  await expect(cue).toContainText("جزئیات؛ بیرون از پوشش"); await cue.click();
  await expect(page.locator("#companion-detail-sheet")).toContainText("36.100000, 52.500000");
});

test("revoking a whole companion group closes its chooser and removes its controls", async ({ page }) => {
  await page.clock.install(); await interceptServices(page, true, { companions: "group" }); await page.goto("/_user/map_v2?tab=sharing");
  await page.getByRole("dialog", { name: "همراهان", exact: true }).getByRole("button", { name: "بازگشت به نقشه" }).click();
  await page.getByRole("button", { name: "انتخاب از ۲ همراه نزدیک هم", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "انتخاب همراهان نزدیک هم" })).toBeVisible();
  await page.route("**/api/_user/location/shares", route => route.fulfill({ json: { owned: [], sharedWithMe: [] } }));
  await page.clock.fastForward(65_000);
  await expect(page.getByRole("dialog")).toHaveCount(0); await expect(page.locator(".v2-companions__control")).toHaveCount(0);
  await expect(page.locator("#v2-section-sharing")).toBeFocused();
});

// Seed actual router history: dismissal must restore both URL and history index.
async function seedWorkspaceBack(page: Page, path = "/_user/map_v2") {
  await page.goto("/_user/sos-history");
  await spaPush(page, path);
  await expect(page.locator("canvas.maplibregl-canvas")).toBeVisible();
}
async function backAndSettle(page: Page) {
  const before = await page.evaluate(() => history.state.position);
  await page.goBack();
  // An aborted router pop restores history asynchronously; do not race another Back.
  await expect.poll(() => page.evaluate(() => history.state.position)).toBe(before);
}

test("Back closes nested offer consent then review without deciding, then leaves the route", async ({ page }) => {
  let decisions = 0; page.on("request", request => { if (/proposals\/[^/]+\/(accept|decline)$/.test(request.url())) decisions++; });
  await interceptServices(page, true, { offers: true });
  await seedWorkspaceBack(page, `/_user/map_v2?offer=${offerId}&custom=keep`);
  const accept = page.getByRole("button", { name: "بررسی پذیرش این مأموریت" });
  await accept.click(); await expect(page.getByRole("dialog")).toHaveCount(2);
  await backAndSettle(page);
  await expect(page.getByRole("dialog")).toHaveCount(1); await expect(accept).toBeFocused();
  await expect(page).toHaveURL(new RegExp(`offer=${offerId}`));
  await backAndSettle(page);
  await expect(page.getByRole("dialog")).toHaveCount(0); await expect(page).toHaveURL(/map_v2\?custom=keep$/);
  expect(decisions).toBe(0);
  await page.goBack(); await expect(page).toHaveURL(/sos-history$/);
});

test("pending offer acceptance consumes repeated Back until the server resolves", async ({ page }) => {
  await interceptServices(page, true, { offers: true });
  let release!: () => void; const pending = new Promise<void>(resolve => { release = resolve; });
  let received = false;
  await page.route(`**/proposals/${offerId}/accept`, async route => {
    received = true; await pending;
    await route.fulfill({ status: 503, json: { error: true, code: "UNAVAILABLE", message: "try later" } });
  });
  await seedWorkspaceBack(page, `/_user/map_v2?offer=${offerId}`);
  await page.getByRole("button", { name: "بررسی پذیرش این مأموریت" }).click();
  await page.getByRole("button", { name: "بله، می‌پذیرم" }).click();
  await expect.poll(() => received).toBe(true);
  try {
    for (let index = 0; index < 2; index++) {
      await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(2);
      await expect(page).toHaveURL(new RegExp(`offer=${offerId}`));
    }
  } finally { release(); }
  await expect(page.getByRole("button", { name: "بازگشت", exact: true })).toBeEnabled();
  await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(1);
});

test("mission Back cancels search consent and nested stop editing without removing the incident", async ({ page }) => {
  await interceptServices(page, true, { mission: true }); await seedWorkspaceBack(page, "/_user/map_v2?tab=missions");
  const search = page.getByRole("button", { name: "جست‌وجوی ایستگاه مأموریت" });
  await search.click(); await page.getByRole("textbox", { name: "نام مکان یا خیابان" }).fill("پارک");
  await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(search).toBeFocused();
  await search.click(); await page.getByRole("textbox", { name: "نام مکان یا خیابان" }).fill("پارک");
  await page.getByRole("button", { name: /پارک نمونه/ }).click();
  await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(search).toBeFocused();
  await search.click(); await page.getByRole("textbox", { name: "نام مکان یا خیابان" }).fill("پارک");
  await page.getByRole("button", { name: /پارک نمونه/ }).click();
  await page.getByRole("button", { name: "افزودن ایستگاه میانی" }).click();
  await page.locator(".mission-route__route-details > summary").click();
  await page.getByRole("button", { name: "ویرایش ایستگاه‌ها؛ ۱ مورد" }).click();
  await backAndSettle(page); await expect(page.getByRole("heading", { name: "مسیر تا محل حادثه" })).toBeVisible();
  await expect(page.locator("#mission-route-panel")).toBeFocused();
  await page.locator(".mission-route__route-details > summary").click();
  await expect(page.getByRole("button", { name: "ویرایش ایستگاه‌ها؛ ۱ مورد" })).toBeVisible();
  await backAndSettle(page); await expect(page.locator("#mission-route-panel")).not.toBeVisible();
  await page.goBack(); await expect(page).toHaveURL(/sos-history$/);
});

test("app menu and SOS Back do not dismiss the mission workspace underneath", async ({ page }) => {
  await interceptServices(page, true, { mission: true }); await seedWorkspaceBack(page, "/_user/map_v2?tab=missions");
  await page.locator("#mission-tool-status").click();
  await expect(page.locator("#mission-status-panel")).toBeVisible();
  await page.getByRole("button", { name: "باز کردن فهرست برنامه" }).click();
  await backAndSettle(page);
  await expect(page.locator("#mission-status-panel")).toBeVisible();
  await page.locator("#v2-sos").click(); await expect(page.getByRole("dialog")).toBeVisible();
  await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("#mission-status-panel")).toBeVisible();
  await backAndSettle(page); await expect(page.locator("#mission-status-panel")).not.toBeVisible();
});

test("mission Back dismisses route-delete consent without clearing a saved stop", async ({ page }) => {
  await interceptServices(page, true, { mission: true }); await seedWorkspaceBack(page, "/_user/map_v2?tab=missions");
  await page.getByRole("button", { name: "جست‌وجوی ایستگاه مأموریت" }).click();
  await page.getByRole("textbox", { name: "نام مکان یا خیابان" }).fill("پارک");
  await page.getByRole("button", { name: /پارک نمونه/ }).click();
  await page.getByRole("button", { name: "افزودن ایستگاه میانی" }).click();
  await page.locator(".mission-route__route-details > summary").click();
  await page.locator(".mission-route__advanced summary").click();
  await page.getByRole("button", { name: "پاک‌کردن برنامهٔ مسیر" }).click();
  await expect(page.getByRole("dialog")).toBeVisible(); await backAndSettle(page);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "ویرایش ایستگاه‌ها؛ ۱ مورد" })).toBeVisible();
  await expect(page.locator("#mission-route-panel")).toBeFocused();
});

test("mission cancellation consumes Back during submission then dismisses safely after failure", async ({ page }) => {
  await interceptServices(page, true, { mission: true });
  const reasonId = "88888888-8888-4888-8888-888888888888";
  await page.route("**/sos/cancellation-reasons?**", route => route.fulfill({ json: [{ id: reasonId, type: "rescuer", key: "test_reason",
    label: "آزمایشی", labelFa: "آزمایشی", requiresCustomText: false, isActive: true }] }));
  let received = false, release!: () => void; const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route(`**/missions/${missionId}/cancel`, async route => {
    received = true; await pending; await route.fulfill({ status: 503, json: { error: true, code: "UNAVAILABLE", message: "try later" } });
  });
  await seedWorkspaceBack(page, "/_user/map_v2?tab=missions");
  await page.getByRole("button", { name: "گزینه‌های بیشتر مأموریت" }).click();
  await backAndSettle(page); await expect(page.getByText("قادر به ادامه نیستم", { exact: true })).not.toBeVisible();
  await page.getByRole("button", { name: "گزینه‌های بیشتر مأموریت" }).click();
  await page.getByText("قادر به ادامه نیستم", { exact: true }).click();
  await page.getByRole("radio", { name: "آزمایشی", exact: true }).check();
  await page.getByRole("button", { name: "ثبت ناتوانی و آگاه‌سازی مرکز" }).click();
  await expect.poll(() => received).toBe(true);
  try {
    await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(1);
    await expect(page.getByRole("button", { name: "گزینه‌های بیشتر مأموریت" })).toBeVisible();
  } finally { release(); }
  await expect(page.getByRole("button", { name: "ادامهٔ مأموریت", exact: true })).toBeEnabled();
  await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "گزینه‌های بیشتر مأموریت" })).toBeVisible();
  await expect(page.getByRole("button", { name: "گزینه‌های بیشتر مأموریت" })).toBeFocused();
});

test("trip Back cancels save and route-delete without saving or clearing the destination", async ({ page }) => {
  await interceptServices(page); await seedWorkspaceBack(page);
  await page.locator(".v2-saved-places summary").click();
  await page.getByRole("button", { name: "ذخیرهٔ نقطهٔ زیر پین" }).click();
  await page.getByRole("textbox", { name: "نام مکان" }).fill("ذخیره نشود");
  await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "ذخیره نشود", exact: true })).toHaveCount(0);
  await page.locator("#v2-confirm-point").click();
  await page.getByRole("button", { name: "جست‌وجوی مکان یا آدرس" }).click();
  await page.getByRole("textbox", { name: "نام مکان یا خیابان" }).fill("پارک");
  await page.getByRole("button", { name: /پارک نمونه/ }).click();
  await page.getByRole("button", { name: "سفر", exact: true }).click();
  await page.locator("#point-route-remove-button").click();
  await expect(page.getByRole("dialog")).toBeVisible(); await backAndSettle(page);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".v2-map-marker[data-kind=destination]")).toHaveCount(1);
  await expect(page.locator("#point-route-remove-button")).toBeFocused();
});

test("SOS Back preserves pending creation and cancels nested consent before its sheet", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await interceptServices(page);
  await page.route("**/_public/incident-types", route => route.fulfill({ json: [{ id: missionId, name: "حادثهٔ آزمایشی", slug: "test-incident",
    icon: null, color: null, description: null, createdAt: "2026-12-06T00:00:00.000Z" }] }));
  let release!: () => void, received = 0; const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/_user/sos/requests", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    received++; await pending; await route.fulfill({ json: { requestId: offerId, status: "pending" } });
  });
  await seedWorkspaceBack(page); await page.locator("#v2-sos").click();
  await expect(page.getByRole("combobox", { name: "انتخاب نوع حادثه" })).toHaveValue("حادثهٔ آزمایشی");
  await page.getByRole("textbox", { name: "شرح وضعیت و نیاز امدادی (۱۰ تا ۵۰۰ نویسه)" }).fill("شرح آزمایشی برای بررسی ایمنی بازگشت");
  await page.getByRole("textbox", { name: "عرض جغرافیایی (lat)" }).fill("35.7");
  await page.getByRole("textbox", { name: "طول جغرافیایی (lon)" }).fill("51.4");
  await page.locator('[data-test="sos-submit"]').click(); await expect.poll(() => received).toBe(1);
  try {
    await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(1);
    await expect(page.getByRole("button", { name: "بستن فرم امداد" })).toBeDisabled();
  } finally { release(); }
  await expect(page.getByText("درخواست امداد شما با موفقیت ثبت شد.", { exact: true })).toBeVisible();
  await page.locator("#sos-new-request-open").click(); await expect(page.getByRole("dialog")).toHaveCount(2);
  await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(page.locator("#sos-new-request-open")).toBeFocused();
  await page.getByRole("button", { name: "لغو این درخواست", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(2);
  await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(page.getByText("درخواست امداد شما با موفقیت ثبت شد.", { exact: true })).toBeVisible();
  await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(received).toBe(1); await expect(page.locator("#v2-sos")).toBeFocused();
});

for (const width of [1280, 390]) {
  test(`independent mission routing and guidance keep one canvas at width ${width}`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 844 });
    if (width === 390) await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await context.grantPermissions(["geolocation"]); await context.setGeolocation({ latitude: 35.74, longitude: 51.44 });
    await interceptServices(page, true, { mission: true });
    const requests: { profile: string }[] = [];
    page.on("request", request => { if (new URL(request.url()).pathname === "/route") requests.push(request.postDataJSON()); });
    const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
    await seedWorkspaceBack(page, "/_user/map_v2?tab=missions");
    await expect(page.locator("[data-v2-mission]")).toBeVisible();
    await expect(page.locator(".mission-desk--embedded")).toHaveCount(0);
    await page.locator("#mission-tool-route").click(); expect(requests).toHaveLength(0);
    await page.getByRole("button", { name: "دریافت موقعیت و مسیر", exact: true }).click();
    await expect(page.getByText("۲ کیلومتر", { exact: true })).toBeVisible();
    await page.locator(".mission-route__route-details > summary").click();
    await page.getByRole("button", { name: "انتخاب مسیر دیگر", exact: true }).click();
    await page.getByRole("button", { name: /^مسیر ۲/ }).click();
    await backAndSettle(page); await expect(page.getByText("۲ کیلومتر", { exact: true })).toBeVisible();
    await page.locator(".mission-route__route-details > summary").click();
    await page.getByRole("button", { name: "انتخاب وسیلهٔ دیگر", exact: true }).click();
    await page.getByRole("button", { name: "پیاده", exact: true }).click();
    await backAndSettle(page); await expect(page.getByText("وسیله: خودرو", { exact: true })).toBeVisible();
    expect(requests).toHaveLength(1);
    await page.locator(".mission-route__route-details > summary").click();
    await page.getByRole("button", { name: "انتخاب وسیلهٔ دیگر", exact: true }).click();
    await page.getByRole("button", { name: "پیاده", exact: true }).click();
    await page.getByRole("button", { name: "تأیید وسیلهٔ انتخابی" }).click();
    await expect(page.getByText("وسیله: پیاده", { exact: true })).toBeVisible();
    await expect.poll(() => requests.at(-1)?.profile).toBe("foot");
    await page.getByRole("button", { name: "شروع راهبری", exact: true }).click();
    await expect(page.locator(".v2-mission-guidance")).toBeVisible();
    await page.locator("#v2-section-sharing").click();
    await expect(page.getByRole("button", { name: /حادثه SOS، حادثه/ })).toHaveCount(0);
    await page.getByRole("dialog", { name: "همراهان", exact: true }).getByRole("button", { name: "بازگشت به نقشه" }).click();
    await page.locator("#v2-section-missions").click();
    await expect(page.locator(".v2-mission-guidance")).toBeVisible();
    await expect(page.getByRole("button", { name: /حادثه SOS، حادثه/ })).toHaveCount(1);
    await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
    await page.getByRole("button", { name: "توقف راهبری", exact: true }).click();
    await expect(page.locator(".v2-mission-guidance")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test("independent mission stop picker leaves the center pin clear and typed stops remain editable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await interceptServices(page, true, { mission: true }); await seedWorkspaceBack(page, "/_user/map_v2?tab=missions");
  await page.locator("#mission-tool-route").click();
  await page.locator(".mission-route__route-details > summary").click();
  await page.getByRole("button", { name: "ویرایش ایستگاه‌ها؛ ۰ مورد" }).click();
  await page.locator(".mission-route__manual summary").click();
  await page.getByRole("textbox", { name: "عرض جغرافیایی ایستگاه" }).fill("35.71");
  await page.getByRole("textbox", { name: "طول جغرافیایی ایستگاه" }).fill("51.41");
  await page.getByRole("button", { name: "افزودن مختصات", exact: true }).click();
  await expect(page.locator(".mission-route__stop-list")).toContainText("35.71000, 51.41000");
  await page.getByRole("button", { name: "افزودن نقطه از نقشه", exact: true }).click();
  await page.getByRole("button", { name: "پین وسط", exact: true }).click();
  await expect(page.locator("#mission-route-panel")).toHaveCount(0);
  await page.locator("#mission-confirm-waypoint").click();
  await expect(page.locator(".mission-route__stop-list li")).toHaveCount(2);
  await page.getByRole("button", { name: "جابه‌جایی ایستگاه 2 به قبل", exact: true }).click();
  await page.getByRole("button", { name: "حذف ایستگاه 2", exact: true }).click();
  await expect(page.locator(".mission-route__stop-list li")).toHaveCount(1);
  await expect(page.getByRole("button", { name: /حادثه SOS، حادثه/ })).toHaveCount(1);
});

test("server-confirmed mission progress updates in place, but a held write cannot advance twice", async ({ page }) => {
  await interceptServices(page, true, { mission: true });
  let release!: () => void, writes = 0; const held = new Promise<void>(resolve => { release = resolve; });
  await page.route(`**/missions/${missionId}/status`, async route => {
    writes++; await held; await route.fulfill({ json: { ...mission, status: "on_the_way" } });
  });
  await seedWorkspaceBack(page, "/_user/map_v2?tab=missions");
  const advance = page.getByRole("button", { name: "شروع حرکت؛ در راه هستم", exact: true });
  await advance.click(); await expect.poll(() => writes).toBe(1);
  try { await expect(advance).toBeDisabled(); } finally { release(); }
  await expect(page.getByRole("button", { name: "به محل حادثه رسیده‌ام", exact: true })).toBeVisible();
  await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1); expect(writes).toBe(1);
});

test("periodic assignment verification withdraws the independent mission incident before recovery", async ({ page }) => {
  await page.clock.install(); await page.emulateMedia({ reducedMotion: "reduce" });
  await interceptServices(page, true, { mission: true }); await page.goto("/_user/map_v2?tab=missions");
  const search = page.getByRole("button", { name: "جست‌وجوی ایستگاه مأموریت" });
  await expect(search).toBeEnabled(); await expect(page.getByRole("button", { name: /حادثه SOS، حادثه/ })).toHaveCount(1);
  await page.route("**/api/_user/sos/missions?**", route => route.fulfill({ status: 503, json: { error: true, code: "UNAVAILABLE", message: "offline" } }));
  await page.clock.fastForward(31_000);
  await expect(search).toHaveCount(0); await expect(page.getByRole("button", { name: /حادثه SOS، حادثه/ })).toHaveCount(0);
  await expect(page.locator("#mission-tool-route")).toHaveCount(0);
  await page.route("**/api/_user/sos/missions?**", route => route.fulfill({ json: { ...emptyPage, items: [mission], total: 1, totalPages: 1 } }));
  await page.clock.fastForward(31_000); await expect(search).toBeEnabled();
  await expect(page.getByRole("button", { name: /حادثه SOS، حادثه/ })).toHaveCount(1);
  await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
});

for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 568 }, { width: 844, height: 390 }]) {
  test(`mission picker and tools stay bounded with an unobscured center at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport); await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await interceptServices(page, true, { mission: true }); await seedWorkspaceBack(page, "/_user/map_v2?tab=missions");
    await page.locator("#mission-tool-route").click();
    await page.locator(".mission-route__route-details > summary").click();
    await page.getByRole("button", { name: "ویرایش ایستگاه‌ها؛ ۰ مورد" }).click();
    await page.getByRole("button", { name: "افزودن نقطه از نقشه", exact: true }).click();
    await page.getByRole("button", { name: "پین وسط", exact: true }).click();
    await expect(page.locator("#mission-confirm-waypoint")).toBeEnabled();
    const boxes = await page.locator(".v2-mission-tools, .v2-mission-picker, .workspace-dock").evaluateAll(elements => elements.map(el => {
      const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, right: r.right, bottom: r.bottom };
    }));
    for (const box of boxes) {
      expect(box.x).toBeGreaterThanOrEqual(0); expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(viewport.width); expect(box.bottom).toBeLessThanOrEqual(viewport.height);
    }
    // The geographic tip is at the map's actual center (not 50 interpreted as pixels).
    const obscured = await page.evaluate(() => {
      const map = document.querySelector(".maplibregl-map")!.getBoundingClientRect();
      const panel = document.querySelector(".v2-mission-picker")!.getBoundingClientRect();
      const x = map.left + map.width / 2, y = map.top + map.height / 2;
      return x >= panel.left && x <= panel.right && y >= panel.top && y <= panel.bottom;
    });
    expect(obscured).toBe(false);
    await page.locator("#mission-confirm-waypoint").click();
    await expect(page.locator(".mission-route__stop-list li")).toHaveCount(1);
    await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
  });
}

const cancelReasonId = "88888888-8888-4888-8888-888888888888";
async function openCreatedSos(page: Page) {
  await interceptServices(page);
  await page.route("**/_public/incident-types", route => route.fulfill({ json: [{ id: missionId, name: "حادثهٔ آزمایشی", slug: "test-incident",
    icon: null, color: null, description: null, createdAt: "2026-12-06T00:00:00.000Z" }] }));
  await page.route("**/_user/sos/requests", route => route.request().method() === "POST"
    ? route.fulfill({ json: { requestId: offerId, status: "pending" } }) : route.fallback());
  await page.route("**/sos/cancellation-reasons?**", route => route.fulfill({ json: [{ id: cancelReasonId, type: "requester", key: "other",
    label: "Other", labelFa: "سایر", requiresCustomText: true, isActive: true }] }));
  await seedWorkspaceBack(page); await page.locator("#v2-sos").click();
  await expect(page.getByRole("combobox", { name: "انتخاب نوع حادثه" })).toHaveValue("حادثهٔ آزمایشی");
  await page.getByRole("textbox", { name: "شرح وضعیت و نیاز امدادی (۱۰ تا ۵۰۰ نویسه)" }).fill("شرح آزمایشی برای بررسی لغو امن درخواست");
  await page.getByRole("textbox", { name: "عرض جغرافیایی (lat)" }).fill("35.7");
  await page.getByRole("textbox", { name: "طول جغرافیایی (lon)" }).fill("51.4");
  await page.locator('[data-test="sos-submit"]').click();
  await expect(page.getByText("درخواست امداد شما با موفقیت ثبت شد.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "لغو این درخواست", exact: true }).click();
  await page.getByRole("radio", { name: "سایر", exact: true }).check();
  await expect(page.getByRole("button", { name: "تأیید لغو درخواست", exact: true })).toBeDisabled();
  await page.getByRole("textbox", { name: "توضیح دلیل (۱۰ تا ۲۰۰ نویسه)" }).fill("دلیل آزمایشی برای لغو درخواست امداد");
}

test("requester SOS cancellation survives Back and Escape during held failure and explicit successful retry", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await openCreatedSos(page);
  let writes = 0, release!: () => void;
  let held = new Promise<void>(resolve => { release = resolve; });
  const bodies: unknown[] = [];
  await page.route(`**/sos/requests/${offerId}/cancel`, async route => {
    const attempt = ++writes; bodies.push(route.request().postDataJSON()); await held;
    await route.fulfill(attempt === 1 ? { status: 503, json: { error: true, code: "UNAVAILABLE", message: "offline" } } : { json: {} });
  });
  const confirm = page.getByRole("button", { name: "تأیید لغو درخواست", exact: true });
  await confirm.click(); await expect.poll(() => writes).toBe(1);
  try {
    await backAndSettle(page); await backAndSettle(page); await page.keyboard.press("Escape"); await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toHaveCount(2); await expect(confirm).toBeDisabled();
    await expect(page.getByRole("button", { name: "بستن فرم امداد" })).toBeDisabled(); expect(writes).toBe(1);
  } finally { release(); }
  await expect(confirm).toBeEnabled(); await expect(page.getByText("درخواست امداد شما لغو شد.", { exact: true })).toHaveCount(0);
  await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "لغو این درخواست", exact: true })).toBeFocused();
  held = new Promise<void>(resolve => { release = resolve; });
  await page.getByRole("button", { name: "لغو این درخواست", exact: true }).click();
  await page.getByRole("radio", { name: "سایر", exact: true }).check();
  await page.getByRole("textbox", { name: "توضیح دلیل (۱۰ تا ۲۰۰ نویسه)" }).fill("تأیید دوبارهٔ دلیل لغو درخواست امداد");
  await confirm.click(); await expect.poll(() => writes).toBe(2);
  try { await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(2); } finally { release(); }
  await expect(page.getByText("درخواست امداد شما لغو شد.", { exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1); expect(writes).toBe(2);
  expect(bodies).toEqual([{ cancellationReasonId: cancelReasonId, customReason: "دلیل آزمایشی برای لغو درخواست امداد" },
    { cancellationReasonId: cancelReasonId, customReason: "تأیید دوبارهٔ دلیل لغو درخواست امداد" }]);
  await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(0); await expect(page.locator("#v2-sos")).toBeFocused();
});

test("requester SOS accepted-mission conflict never claims cancellation or silently retries", async ({ page }) => {
  await openCreatedSos(page); let writes = 0;
  await page.route(`**/sos/requests/${offerId}/cancel`, route => { writes++; return route.fulfill({ status: 409,
    json: { error: true, code: "SOS_ALREADY_IN_PROGRESS", message: "already accepted" } }); });
  const confirm = page.getByRole("button", { name: "تأیید لغو درخواست", exact: true });
  await confirm.click(); await expect(page.getByText(/لغوی ثبت نشد/)).toBeVisible(); await expect(confirm).toBeDisabled();
  await page.keyboard.press("Enter"); expect(writes).toBe(1);
  await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "لغو این درخواست", exact: true })).toHaveCount(0);
  await expect(page.getByText("درخواست امداد شما لغو شد.", { exact: true })).toHaveCount(0);
  await expect(page.getByText("وضعیت درخواست تغییر کرده است؛ دوباره بررسی کنید", { exact: true })).toBeVisible();
});

const deviceIds = ["99999999-9999-4999-8999-999999999999", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"];
async function openShareWithRecipient(page: Page) {
  await interceptServices(page);
  await page.route("**/_user/users/search?**", route => route.fulfill({ json: { ...emptyPage, total: 1, totalPages: 1,
    items: [{ id: companionIds[0], username: "recipient", category: null, avgRating: null, isOnline: true, distance: null }] } }));
  await page.route("**/_user/devices", route => route.fulfill({ json: deviceIds.map((deviceId, index) => ({
    id: deviceId, deviceId, deviceName: index ? "تلفن دوم" : "این مرورگر", ip: null, isCurrentDevice: index === 0,
    lastActiveAt: "2026-12-06T00:00:00.000Z", isOnline: true
  })) }));
  await seedWorkspaceBack(page, "/_user/map_v2?tab=sharing");
  await page.getByRole("button", { name: "اشتراک موقعیت", exact: true }).click();
  await page.getByRole("textbox", { name: "جست‌وجوی نام کاربری" }).fill("recipient");
  await page.getByRole("button", { name: /افزودن recipient/ }).click();
}
function priorityRequired() { return { status: 409, json: { error: true, code: "PRIORITY_DEVICE_REQUIRED", message: "choose device", issues: [{ deviceIds }] } }; }

test("sharing device retry locks selection and survives repeated Back and Escape until the response", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await openShareWithRecipient(page);
  let writes = 0, release!: () => void; let held = new Promise<void>(resolve => { release = resolve; });
  const bodies: { priorityDeviceId?: string }[] = [];
  await page.route("**/_user/location/share", async route => {
    const attempt = ++writes; bodies.push(route.request().postDataJSON());
    if (attempt === 1) return route.fulfill(priorityRequired());
    await held;
    return route.fulfill(attempt === 2 ? { status: 503, json: { error: true, code: "UNAVAILABLE", message: "offline" } } : { json: {
      shares: [{ id: offerId, ownerId: owner, targetUserId: companionIds[0], mode: "timed", expiresAt: "2026-12-06T01:00:00.000Z",
        isRevoked: false, priorityDeviceId: deviceIds[1], note: null, createdAt: "2026-12-06T00:00:00.000Z" }], createdShareIds: [offerId], reusedShareIds: []
    } });
  });
  await page.getByRole("button", { name: "اشتراک موقعیت زنده", exact: true }).click();
  const chooser = page.getByRole("dialog", { name: "دستگاه پخش‌کننده", exact: true });
  await expect(chooser).toBeVisible(); await chooser.getByRole("radio", { name: "تلفن دوم", exact: true }).check();
  await chooser.getByRole("button", { name: "ادامه", exact: true }).click(); await expect.poll(() => writes).toBe(2);
  try {
    await expect(chooser.getByRole("radio").first()).toBeDisabled();
    await backAndSettle(page); await backAndSettle(page); await page.keyboard.press("Escape"); await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toHaveCount(3); await expect(chooser).toBeVisible(); expect(writes).toBe(2);
  } finally { release(); }
  await expect(chooser.getByRole("alert")).toBeVisible(); await expect(chooser.getByRole("button", { name: "ادامه", exact: true })).toBeEnabled();
  await expect(page.getByText("اشتراک موقعیت در سرور ثبت شد.", { exact: true })).toHaveCount(0);
  held = new Promise<void>(resolve => { release = resolve; });
  await chooser.getByRole("button", { name: "ادامه", exact: true }).click(); await expect.poll(() => writes).toBe(3);
  try { await backAndSettle(page); await expect(chooser).toBeVisible(); } finally { release(); }
  await expect(page.getByText("اشتراک موقعیت در سرور ثبت شد.", { exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1); expect(writes).toBe(3);
  expect(bodies.map(body => body.priorityDeviceId)).toEqual([undefined, deviceIds[1], deviceIds[1]]);
});

for (const closeWith of ["Back", "Escape"] as const) {
  test(`idle sharing device chooser ${closeWith} returns to its draft without posting a retry`, async ({ page }) => {
    await openShareWithRecipient(page); let writes = 0;
    await page.route("**/_user/location/share", route => { writes++; return route.fulfill(priorityRequired()); });
    const submit = page.getByRole("button", { name: "اشتراک موقعیت زنده", exact: true });
    await submit.click(); const chooser = page.getByRole("dialog", { name: "دستگاه پخش‌کننده", exact: true }); await expect(chooser).toBeVisible();
    if (closeWith === "Back") await backAndSettle(page); else await page.keyboard.press("Escape");
    await expect(chooser).toHaveCount(0); await expect(submit).toBeFocused(); expect(writes).toBe(1);
    await expect(page.locator(".share-dialog__chips")).toContainText("recipient");
    await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(1);
    await expect(page.locator("#map-share-location-button")).toBeFocused();
  });
}

for (const width of [1280, 390]) {
  test(`sharing history nested calendar and clock consume Back before their draft at width ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    if (width === 390) await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await openShareWithRecipient(page);
    await page.getByRole("button", { name: /تاریخچهٔ مسیر فقط نقاط/ }).click();
    await page.getByRole("button", { name: "انتخاب بازهٔ دلخواه", exact: true }).click();
    const date = page.getByRole("textbox", { name: "شروع بازه، تاریخ میلادی", exact: true });
    const clock = page.getByRole("textbox", { name: "شروع بازه، ساعت", exact: true });
    const before = [await date.inputValue(), await clock.inputValue()];
    await date.click(); await expect(page.getByRole("dialog", { name: "شروع بازه، تاریخ میلادی", exact: true })).toBeVisible();
    await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(2); await expect(date).toBeFocused();
    await clock.click(); await expect(page.getByRole("dialog", { name: "شروع بازه، ساعت", exact: true })).toBeVisible();
    await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(2); await expect(clock).toBeFocused();
    expect([await date.inputValue(), await clock.inputValue()]).toEqual(before);
    await expect(page.locator(".share-dialog__chips")).toContainText("recipient");
    await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(1); await expect(page.locator("#map-share-location-button")).toBeFocused();
    await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
  });
}

test("a held history grant keeps its draft locked without treating Back or Escape as revocation", async ({ page }) => {
  await openShareWithRecipient(page);
  await page.getByRole("button", { name: /تاریخچهٔ مسیر فقط نقاط/ }).click();
  let release!: () => void, writes = 0; const held = new Promise<void>(resolve => { release = resolve; });
  const bodies: { targetUserIds: string[]; from: string; to: string }[] = [];
  await page.route("**/_user/location/history/share", async route => {
    writes++; bodies.push(route.request().postDataJSON()); await held;
    await route.fulfill({ status: 503, json: { error: true, code: "UNAVAILABLE", message: "offline" } });
  });
  const submit = page.getByRole("button", { name: "اشتراک تاریخچه", exact: true });
  await submit.click(); await expect.poll(() => writes).toBe(1);
  try {
    await backAndSettle(page); await page.keyboard.press("Escape"); await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toHaveCount(2);
    await expect(page.getByRole("button", { name: "بستن فرم اشتراک موقعیت", exact: true })).toBeDisabled();
    await expect(page.getByRole("textbox", { name: "جست‌وجوی نام کاربری" })).toBeDisabled(); expect(writes).toBe(1);
  } finally { release(); }
  await expect(submit).toBeEnabled(); await expect(page.locator(".share-dialog__alert")).toBeVisible();
  await expect(page.getByText("اشتراک موقعیت در سرور ثبت شد.", { exact: true })).toHaveCount(0);
  expect(bodies[0]?.targetUserIds).toEqual([companionIds[0]]);
  expect(Date.parse(bodies[0]!.to) - Date.parse(bodies[0]!.from)).toBe(24 * 60 * 60 * 1000);
  await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(page.locator("#map-share-location-button")).toBeFocused(); expect(writes).toBe(1);
});


async function expectAccessible(page: Page, surface: string) {
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter(animation =>
    animation.playState === "running" && animation.effect?.getComputedTiming().iterations !== Infinity).length)).toBe(0);
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(result.violations.map(issue => ({ id: issue.id, impact: issue.impact, description: issue.description,
    nodes: issue.nodes.map(node => ({ target: node.target, summary: node.failureSummary })) })), surface).toEqual([]);
}

for (const width of [1280, 390]) {
  test(`V2 accessibility scan covers trip and secondary surfaces at width ${width}`, async ({ page }) => {
    test.setTimeout(120_000); await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: width === 390 ? "reduce" : "no-preference" });
    await interceptServices(page); await seedWorkspaceBack(page);
    await expect(page.locator("#v2-confirm-point")).toBeEnabled(); await expectAccessible(page, "trip origin");
    await page.getByRole("button", { name: "باز کردن فهرست برنامه", exact: true }).click();  await expectAccessible(page, "app menu");
    await backAndSettle(page);
    await page.getByRole("button", { name: "جست‌وجوی مکان یا آدرس", exact: true }).click(); await expectAccessible(page, "place search");
    await backAndSettle(page);
    await page.locator("#v2-sos").click(); await expectAccessible(page, "SOS form"); await backAndSettle(page);
    await page.locator("#v2-section-sharing").click(); await expectAccessible(page, "companion list");
    await page.getByRole("button", { name: "اشتراک موقعیت", exact: true }).click(); await expectAccessible(page, "share form");
    await page.getByRole("button", { name: /تاریخچهٔ مسیر فقط نقاط/ }).click();
    await page.getByRole("button", { name: "انتخاب بازهٔ دلخواه", exact: true }).click();
    await page.getByRole("textbox", { name: "شروع بازه، تاریخ میلادی", exact: true }).click(); await expectAccessible(page, "history calendar");
    const calendarNavigation = page.getByRole("group", { name: "ماه و سال میلادی", exact: true });
    await calendarNavigation.getByRole("button", { name: /؛ انتخاب سال$/ }).click();
    await expect(page.locator(".v-date-picker-years")).toBeVisible(); await expectAccessible(page, "history calendar year selection");
    await page.locator(".v-date-picker-years .v-btn--active").click();
    await calendarNavigation.getByRole("button", { name: /؛ انتخاب ماه$/ }).click();
    await expect(page.locator(".v-date-picker-months")).toBeVisible(); await expectAccessible(page, "history calendar month selection");
    await page.locator(".v-date-picker-months .v-btn--active").click();
    await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(2);
    await page.getByRole("textbox", { name: "شروع بازه، ساعت", exact: true }).click(); await expectAccessible(page, "history clock");
  });
  test(`V2 accessibility scan covers independent mission surfaces at width ${width}`, async ({ page }) => {
    test.setTimeout(90_000); await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: width === 390 ? "reduce" : "no-preference" });
    await interceptServices(page, true, { mission: true }); await seedWorkspaceBack(page, "/_user/map_v2?tab=missions");
    await expect(page.locator("#mission-tool-route")).toBeVisible(); await expectAccessible(page, "mission progress");
    await page.locator("#mission-tool-route").click(); await expectAccessible(page, "mission route");
    await page.locator(".mission-route__route-details > summary").click();
    await page.getByRole("button", { name: "ویرایش ایستگاه‌ها؛ ۰ مورد" }).click(); await expectAccessible(page, "mission stops");
  });
}

for (const width of [1280, 390]) {
  for (const closeWith of ["Back", "Escape"] as const) {
    test(`SOS incident popover ${closeWith} preserves its form and underlying mission at width ${width}`, async ({ page }) => {
      test.setTimeout(90_000); // Includes a full axe scan, like the other accessibility scenarios.
      await page.setViewportSize({ width, height: 844 });
      if (width === 390) await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
      await interceptServices(page, true, { mission: true });
      await page.route("**/_public/incident-types", route => route.fulfill({ json: [
        { id: missionId, name: "حادثهٔ اول", slug: "incident-one", icon: null, color: null, description: null, createdAt: "2026-12-06T00:00:00.000Z" },
        { id: offerId, name: "حادثهٔ دوم", slug: "incident-two", icon: null, color: null, description: null, createdAt: "2026-12-06T00:00:00.000Z" }
      ] }));
      let writes = 0; page.on("request", request => { if (request.method() === "POST" && new URL(request.url()).pathname.endsWith("/sos/requests")) writes++; });
      await seedWorkspaceBack(page, "/_user/map_v2?tab=missions");
      await page.locator("#mission-tool-route").click(); await expect(page.locator("#mission-route-panel")).toBeVisible();
      await page.locator("#v2-sos").click();
      const incidentField = page.getByRole("combobox", { name: "انتخاب نوع حادثه", exact: true });
      const description = page.getByRole("textbox", { name: "شرح وضعیت و نیاز امدادی (۱۰ تا ۵۰۰ نویسه)" });
      await description.fill("پیش‌نویس امداد برای بررسی بازگشت بدون ارسال");
      await incidentField.focus(); await incidentField.press("ArrowDown"); await page.getByRole("option", { name: "حادثهٔ اول", exact: true }).click();
      await incidentField.focus(); await incidentField.press("ArrowDown"); await expect(page.getByRole("listbox")).toBeVisible();
      await expectAccessible(page, "open SOS incident list");
      if (closeWith === "Back") await backAndSettle(page); else await page.keyboard.press("Escape");
      await expect(page.getByRole("listbox")).toHaveCount(0); await expect(page.getByRole("dialog")).toHaveCount(1);
      await expect(incidentField).toBeFocused(); await expect(incidentField).toHaveValue("حادثهٔ اول");
      await expect(description).toHaveValue("پیش‌نویس امداد برای بررسی بازگشت بدون ارسال");
      await expect(page).toHaveURL(/map_v2\?tab=missions$/); expect(writes).toBe(0);
      // The modal excludes its background, including the independently teleported launcher.
      expect(await page.locator("#app").evaluate(element => (element as HTMLElement).inert)).toBe(true);
      expect(await page.locator(".map-sidebar__launcher").evaluate(element => (element as HTMLElement).inert)).toBe(true);
      await backAndSettle(page); await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.locator("#mission-route-panel")).toBeVisible(); await expect(page.locator("#v2-sos")).toBeFocused();
      await expect.poll(() => page.locator("#app").evaluate(element => (element as HTMLElement).inert)).toBe(false);
      await expect.poll(() => page.locator(".map-sidebar__launcher").evaluate(element => (element as HTMLElement).inert)).toBe(false);
      await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
    });
  }
}

type GpsInput = { lat: number; lon: number; accuracy: number; ageMs?: number; speed?: number };
declare global {
  interface Window { __missionPresenceAudit: { aborts: number }; __mapV2Gps: { fix: (input: GpsInput) => void; fail: (code: number) => void; watches: () => number; starts: () => number } }
}
/** Native boundary fixture only; all permission/quality UI and domain logic remains mounted. */
async function installGpsFixture(page: Page) {
  await page.addInitScript(() => {
    let sequence = 0, starts = 0, latest: GeolocationPosition | null = null;
    const watches = new Map<number, { success: PositionCallback; error?: PositionErrorCallback | null }>();
    const pending: { success: PositionCallback; error?: PositionErrorCallback | null }[] = [];
    Object.defineProperty(navigator, "geolocation", { configurable: true, value: {
      watchPosition(success: PositionCallback, error?: PositionErrorCallback | null) {
        const id = ++sequence; starts++; watches.set(id, { success, error });
        const cached = latest; if (cached) queueMicrotask(() => { if (watches.has(id)) success(cached); });
        return id;
      },
      clearWatch(id: number) { watches.delete(id); },
      getCurrentPosition(success: PositionCallback, error?: PositionErrorCallback | null) {
        const cached = latest; if (cached) queueMicrotask(() => success(cached)); else pending.push({ success, error });
      }
    } });
    window.__mapV2Gps = {
      watches: () => watches.size, starts: () => starts,
      fix(input) {
        latest = { coords: { latitude: input.lat, longitude: input.lon, accuracy: input.accuracy,
          altitude: null, altitudeAccuracy: null, heading: null, speed: input.speed ?? null }, timestamp: Date.now() - (input.ageMs ?? 0) } as GeolocationPosition;
        for (const watch of [...watches.values(), ...pending.splice(0)]) watch.success(latest);
      },
      fail(code) {
        latest = null;
        const error = { code, message: "Simulated GPS boundary failure", PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 } as GeolocationPositionError;
        for (const watch of [...watches.values(), ...pending.splice(0)]) watch.error?.(error);
      }
    };
  });
}

async function sendGpsFix(page: Page, input: GpsInput) {
  // Advance between observations explicitly: Playwright's auto clock can quantize time backwards
  // by a frame across evaluate calls. The domain must continue rejecting out-of-order native samples.
  await page.clock.runFor(100);
  await page.evaluate(input => window.__mapV2Gps.fix(input), input);
}

for (const width of [1280, 390]) {
  test(`trip GPS denial, explicit retry, weak and silent recovery preserve the journey at width ${width}`, async ({ page }) => {
    test.setTimeout(120_000); await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: "reduce" });
    await page.clock.install(); await installGpsFixture(page); await interceptServices(page);
    const origins: { lat: number; lon: number }[] = [], writes: string[] = [], errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", request => {
      const path = new URL(request.url()).pathname;
      if (request.method() === "POST" && path.endsWith("/route")) origins.push(request.postDataJSON().from);
      if (request.method() === "POST" && path.startsWith("/api/_user/")) writes.push(path);
    });
    await page.goto("/_user/map_v2"); await page.locator("#v2-confirm-point").click();
    await page.getByRole("button", { name: "جست‌وجوی مکان یا آدرس" }).click();
    await page.getByRole("textbox", { name: "نام مکان یا خیابان" }).fill("پارک");
    await page.getByRole("button", { name: /پارک نمونه/ }).click();
    await page.getByRole("button", { name: "سفر", exact: true }).click();
    await expect.poll(() => origins.length).toBeGreaterThan(0);
    await page.getByRole("button", { name: "شروع و انتظار برای GPS", exact: true }).click();
    const guidance = page.getByRole("region", { name: "راهبری سفر", exact: true });
    await expect(guidance).toBeVisible();
    // The existing application bridge records explicit trip start once; GPS retry/recovery must not repeat it.
    await expect.poll(() => writes).toEqual(["/api/_user/location/trip"]);
    const startWrites = [...writes];
    const initialStarts = await page.evaluate(() => window.__mapV2Gps.starts());
    await page.evaluate(() => window.__mapV2Gps.fail(1));
    await expect(guidance).toContainText("دسترسی مکان قطع شد");
    await expect(guidance.getByRole("button", { name: "تلاش دوباره برای GPS", exact: true })).toBeVisible();
    expect(await page.evaluate(() => window.__mapV2Gps.watches())).toBe(0);
    await expectAccessible(page, "trip denied GPS recovery action");
    await guidance.getByRole("button", { name: "تلاش دوباره برای GPS", exact: true }).click();
    expect(await page.evaluate(() => window.__mapV2Gps.watches())).toBe(1);
    await expect(guidance).toBeFocused();
    await expect(guidance.getByRole("button", { name: "تلاش دوباره برای GPS", exact: true })).toHaveCount(0);
    const origin = origins.at(-1)!;
    await sendGpsFix(page, { ...origin, accuracy: 200, speed: 10 });
    await expect(guidance).toContainText("سیگنال GPS ضعیف");
    await expect(guidance.locator(".v2-trip-metrics strong").first()).toHaveText("—");
    await sendGpsFix(page, { ...origin, accuracy: 10, speed: 10 });
    await expect(guidance.locator(".v2-trip-metrics strong").first()).not.toHaveText("—");
    await expect(guidance).toContainText("۳۶");
    const routeReads = origins.length;
    await page.clock.fastForward(20_001);
    await expect(guidance).toContainText("موقعیت قبلی دیگر زنده نیست");
    await expect(guidance.locator(".v2-trip-metrics strong").first()).toHaveText("—");
    await sendGpsFix(page, { ...origin, accuracy: 10, ageMs: 21_000 });
    await expect(guidance.locator(".v2-trip-metrics strong").first()).toHaveText("—");
    await sendGpsFix(page, { ...origin, accuracy: 10, speed: 10 });
    await expect(guidance.locator(".v2-trip-metrics strong").first()).not.toHaveText("—");
    expect(origins).toHaveLength(routeReads); expect(writes).toEqual(startWrites);
    expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(initialStarts + 1);
    await expectAccessible(page, "trip recovered GPS guidance");
    await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1); expect(errors).toEqual([]);
    await guidance.getByRole("button", { name: "پایان سفر", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "پایان سفر", exact: true }).click();
    expect(await page.evaluate(() => window.__mapV2Gps.watches())).toBe(0);
  });

  test(`mission GPS rejects cached and weak observations, recovers and revokes denied consent at width ${width}`, async ({ page }) => {
    test.setTimeout(120_000); await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: "reduce" });
    await page.clock.install(); await installGpsFixture(page); await interceptServices(page, true, { mission: true });
    const saves: string[] = [], errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", request => { if (request.method() === "POST" && new URL(request.url()).pathname.endsWith("/suggested-route")) saves.push(request.url()); });
    await page.goto("/_user/map_v2?tab=missions"); await page.locator("#mission-tool-route").click();
    await sendGpsFix(page, { lat: 35.74, lon: 51.44, accuracy: 10 });
    await page.getByRole("button", { name: "دریافت موقعیت و مسیر", exact: true }).click();
    await expect(page.getByText("۲ کیلومتر", { exact: true })).toBeVisible();
    const initialStarts = await page.evaluate(() => window.__mapV2Gps.starts());
    await page.getByRole("button", { name: "شروع راهبری", exact: true }).click();
    const guidance = page.locator(".v2-mission-guidance");
    await expect(guidance).toContainText("راهبری GPS فعال است"); await expect(guidance).toContainText("مستقیم تا حادثه");
    await expect.poll(() => saves.length).toBe(1);
    await sendGpsFix(page, { lat: 35.74, lon: 51.44, accuracy: 400 });
    await expect(guidance).toContainText("در انتظار GPS"); await expect(guidance).not.toContainText("مستقیم تا حادثه");
    await expect(page.getByRole("alert").filter({ hasText: "GPS دقیق نیست" })).toBeVisible();
    await sendGpsFix(page, { lat: 35.74, lon: 51.44, accuracy: 10 });
    await expect(guidance).toContainText("راهبری GPS فعال است");
    await page.clock.fastForward(20_001); await expect(guidance).toContainText("در انتظار GPS");
    for (const ageMs of [21_000, -2_000]) {
      await sendGpsFix(page, { lat: 35.74, lon: 51.44, accuracy: 10, ageMs });
      await expect(guidance).not.toContainText("مستقیم تا حادثه");
    }
    await sendGpsFix(page, { lat: 35.74, lon: 51.44, accuracy: 10 });
    await expect(guidance).toContainText("راهبری GPS فعال است");
    await page.evaluate(() => window.__mapV2Gps.fail(3)); await expect(guidance).toContainText("در انتظار GPS");
    await sendGpsFix(page, { lat: 35.74, lon: 51.44, accuracy: 10 });
    await expect(guidance).toContainText("راهبری GPS فعال است"); expect(saves).toHaveLength(1);
    expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(initialStarts + 1);
    await page.evaluate(() => window.__mapV2Gps.fail(1)); await expect(guidance).toHaveCount(0);
    expect(await page.evaluate(() => window.__mapV2Gps.watches())).toBe(0);
    await expect(page.getByRole("alert").filter({ hasText: "دسترسی موقعیت قطع شده" })).toBeVisible();
    await expectAccessible(page, "mission denied GPS keeps authoritative error");
    await page.locator("#mission-tool-route").click(); await expect(page.getByText("۲ کیلومتر", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "شروع راهبری", exact: true }).click();
    await expect(guidance).toContainText("در انتظار GPS");
    await sendGpsFix(page, { lat: 35.74, lon: 51.44, accuracy: 10 });
    await expect(guidance).toContainText("راهبری GPS فعال است");
    await expect.poll(() => saves.length).toBe(2); // Only the explicit restart repeats the existing route persistence action.
    await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
    await expect(guidance).toHaveCount(0); expect(await page.evaluate(() => window.__mapV2Gps.watches())).toBe(0);
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(initialStarts + 2);
    await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1); expect(errors).toEqual([]);
  });
}

for (const width of [1280, 390]) {
  test(`trip foreground suspension releases only navigation consent and needs explicit restart at width ${width}`, async ({ page }) => {
    test.setTimeout(120_000); await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: "reduce" });
    await page.clock.install(); await installGpsFixture(page); await interceptServices(page);
    const origins: { lat: number; lon: number }[] = [], leases: boolean[] = [], errors: string[] = [];
    const otherWrites: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", request => {
      const path = new URL(request.url()).pathname;
      if (request.method() !== "POST") return;
      if (path.endsWith("/route")) origins.push(request.postDataJSON().from);
      else if (path.endsWith("/_user/location/trip")) leases.push(request.postDataJSON().active);
      else if (path.startsWith("/api/_user/")) otherWrites.push(path);
    });
    await page.goto("/_user/map_v2"); await page.locator("#v2-confirm-point").click();
    await page.getByRole("button", { name: "جست‌وجوی مکان یا آدرس" }).click();
    await page.getByRole("textbox", { name: "نام مکان یا خیابان" }).fill("پارک");
    await page.getByRole("button", { name: /پارک نمونه/ }).click();
    await page.getByRole("button", { name: "سفر", exact: true }).click();
    await expect.poll(() => origins.length).toBeGreaterThan(0);
    await page.getByRole("button", { name: "شروع و انتظار برای GPS", exact: true }).click();
    await sendGpsFix(page, { ...origins.at(-1)!, accuracy: 10 });
    const guidance = page.getByRole("region", { name: "راهبری سفر", exact: true });
    await expect(guidance.locator(".v2-trip-metrics strong").first()).not.toHaveText("—");
    await expect.poll(() => leases).toEqual([true]);
    let starts = await page.evaluate(() => window.__mapV2Gps.starts());
    for (const event of ["visibilitychange", "pagehide"]) {
      await page.evaluate(event => {
        if (event === "visibilitychange") {
          Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
          document.dispatchEvent(new Event(event));
        } else window.dispatchEvent(new Event(event));
      }, event);
      await expect(guidance).toHaveCount(0);
      await expect.poll(() => leases.at(-1)).toBe(false);
      expect(await page.evaluate(() => window.__mapV2Gps.watches())).toBe(0);
      await expect(page.locator('.v2-map-marker[data-kind="own"]')).toHaveCount(0);
      await expect(page.locator('.v2-map-marker[data-kind="destination"]')).toHaveCount(1);
      await expect(page.getByText("۲ کیلومتر", { exact: true })).toBeVisible();
      await expect(page.getByText(/راهبری و نمایش موقعیت در پس‌زمینه متوقف شد/)).toBeVisible();
      const stoppedLeases = [...leases];
      await page.evaluate(() => {
        Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
        document.dispatchEvent(new Event("visibilitychange")); window.dispatchEvent(new Event("pageshow"));
      });
      await sendGpsFix(page, { ...origins.at(-1)!, accuracy: 10 });
      await expect(guidance).toHaveCount(0); expect(leases).toEqual(stoppedLeases);
      expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(starts);
      await expectAccessible(page, "foreground-suspended trip plan");
      await page.getByRole("button", { name: "شروع و انتظار برای GPS", exact: true }).click();
      await expect(guidance).toBeVisible();
      await expect(guidance.locator(".v2-trip-metrics strong").first()).not.toHaveText("—");
      await expect.poll(() => leases.length).toBe(stoppedLeases.length + 1); expect(leases.at(-1)).toBe(true);
      starts = await page.evaluate(() => window.__mapV2Gps.starts());
    }
    expect(leases).toEqual([true, false, true, false, true]); expect(otherWrites).toEqual([]);
    await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1); expect(errors).toEqual([]);
    await guidance.getByRole("button", { name: "پایان سفر", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "پایان سفر", exact: true }).click();
    await expect.poll(() => leases).toEqual([true, false, true, false, true, false]);
  });
}

for (const width of [1280, 390]) for (const kind of ["single", "group"] as const) {
  test(`known grant expiry withdraws ${kind} during ${kind === "single" ? "failed" : "held"} verification at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: width === 390 ? "reduce" : "no-preference" });
    await page.clock.install(); await interceptServices(page, true, { companions: kind });
    const shares = companionShares(kind), writes: string[] = [];
    page.on("request", request => { if (request.url().includes("/api/_user/") && request.method() !== "GET") writes.push(request.url()); });
    let expiresAt = 0;
    await page.route("**/api/_user/location/shares", async route => {
      expiresAt = await page.evaluate(() => Date.now()) + 70_000;
      await route.fulfill({ json: { ...shares, sharedWithMe: shares.sharedWithMe.map(row => ({ ...row, mode: "timed", expiresAt: new Date(expiresAt).toISOString() })) } });
    });
    await page.goto("/_user/map_v2?tab=sharing");
    await page.getByRole("dialog", { name: "همراهان", exact: true }).getByRole("button", { name: "بازگشت به نقشه" }).click();
    if (kind === "single") {
      await page.getByRole("button", { name: "اطلاعات همراه همراه اول؛ موقعیت قدیمی یا بدون زمان", exact: true }).click();
      await expect(page.locator("#companion-detail-sheet")).toBeVisible();
    } else {
      await page.getByRole("button", { name: "انتخاب از ۲ همراه نزدیک هم", exact: true }).click();
      await expect(page.getByRole("dialog", { name: "انتخاب همراهان نزدیک هم" })).toBeVisible();
    }
    let reads = 0, release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/api/_user/location/shares", async route => {
      reads++;
      if (kind === "group") await held;
      await route.fulfill({ status: 503, json: { error: true, code: "UNAVAILABLE", message: "offline" } });
    });
    try {
      await page.clock.fastForward(65_000); await expect.poll(() => reads).toBeGreaterThan(0);
      // The detail card and its Vuetify overlay both expose dialog semantics.
      await expect(kind === "single" ? page.locator("#companion-detail-sheet") : page.getByRole("dialog", { name: "انتخاب همراهان نزدیک هم" })).toBeVisible();
      const remaining = expiresAt - await page.evaluate(() => Date.now());
      await page.clock.fastForward(Math.max(1, remaining + 1));
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.locator(".v2-companions__control")).toHaveCount(0);
      await expect(page.locator("#v2-section-sharing")).toBeFocused();
      await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
      expect(writes).toEqual([]);
    } finally { release(); }
  });
}

for (const width of [1280, 390]) for (const closeWith of ["Back", "Escape"] as const) {
  test(`History select popovers ${closeWith} preserve selection, draft and track at ${width}px`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: width === 390 ? "reduce" : "no-preference" });
    await interceptServices(page);
    const points = [{ lat: 35.7, lon: 51.35, timestamp: "2026-12-05T10:00:00.000Z" },
      { lat: 35.71, lon: 51.36, timestamp: "2026-12-05T11:00:00.000Z" }];
    const grants = companionIds.map((id, index) => ({ id, ownerId: id, targetUserId: owner, from: points[0]!.timestamp,
      to: points[1]!.timestamp, maxPoints: null, createdAt: "2026-12-05T12:00:00.000Z",
      owner: { id, username: index ? "همراه تاریخچه دوم" : "همراه تاریخچه اول" } }));
    let trackReads = 0; const writes: string[] = [], errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", request => { if (request.url().includes("/api/_user/") && request.method() !== "GET") writes.push(request.url()); });
    await page.route("**/api/_user/location/history/shares", route => route.fulfill({ json: { owned: [], sharedWithMe: grants } }));
    await page.route(/\/api\/_user\/location\/history(?:\?|\/shared\/)/, route => {
      trackReads++; return route.fulfill({ json: { points, totalPoints: 2 } });
    });
    await seedWorkspaceBack(page, "/_user/map_v2?tab=history");
    const parent = page.getByRole("dialog", { name: "تاریخچهٔ مسیر", exact: true });
    const preset = parent.getByRole("button", { name: "۱ روز", exact: true });
    await preset.focus(); await preset.press(closeWith === "Back" ? "Enter" : "Space");
    const speed = page.getByRole("combobox", { name: "سرعت پخش", exact: true });
    await expect(speed).toBeEnabled(); await expect(parent.locator(".history-playback__status")).toContainText("۲ نقطه");
    const fields = parent.locator('input[type="datetime-local"]');
    await fields.first().fill("2026-12-04T08:00");
    const draft = await fields.evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value));
    const scrub = page.getByRole("slider", { name: "جابه‌جایی در مسیر", exact: true });
    await scrub.focus(); await scrub.press("End"); const cursor = await scrub.getAttribute("aria-valuenow");
    const dismiss = async () => { if (closeWith === "Back") await backAndSettle(page); else await page.keyboard.press("Escape"); };
    const beforeSpeed = trackReads; expect(beforeSpeed).toBe(1); // Native preset keyboard activation requests once.
    await speed.focus(); await speed.press("ArrowDown"); await expect(page.getByRole("listbox")).toBeVisible();
    if (closeWith === "Back") await expectAccessible(page, "History playback speed menu");
    await dismiss(); await expect(page.getByRole("listbox")).toHaveCount(0); await expect(speed).toBeFocused();
    await expect(parent).toBeVisible(); await expect(speed).toHaveValue("۱۶×");
    expect(await fields.evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value))).toEqual(draft);
    await expect(scrub).toHaveAttribute("aria-valuenow", cursor!); expect(trackReads).toBe(beforeSpeed);
    await speed.press("ArrowDown"); await page.getByRole("option", { name: "۴×", exact: true }).click();
    await expect(speed).toHaveValue("۴×"); await expect(page.getByRole("listbox")).toHaveCount(0);
    await parent.getByRole("button", { name: "مسیر همراهم", exact: true }).click();
    const grant = page.getByRole("combobox", { name: "کدام اشتراک", exact: true });
    await grant.focus(); await grant.press("ArrowDown"); await page.getByRole("option", { name: /همراه تاریخچه اول/ }).click();
    await expect(parent.locator(".history-playback__status")).toContainText("اشتراک همراه تاریخچه اول");
    await scrub.focus(); await scrub.press("End"); const sharedCursor = await scrub.getAttribute("aria-valuenow");
    const beforeGrant = trackReads, selection = await grant.inputValue();
    await grant.focus(); await grant.press("ArrowDown"); await expect(page.getByRole("listbox")).toBeVisible();
    if (closeWith === "Back") await expectAccessible(page, "History received-grant menu");
    await dismiss(); await expect(page.getByRole("listbox")).toHaveCount(0); await expect(grant).toBeFocused();
    await expect(parent).toBeVisible(); await expect(grant).toHaveValue(selection); await expect(speed).toHaveValue("۴×");
    await expect(scrub).toHaveAttribute("aria-valuenow", sharedCursor!); expect(trackReads).toBe(beforeGrant);
    await expect(parent.locator(".history-playback__status")).toContainText("اشتراک همراه تاریخچه اول");
    await grant.press("ArrowDown"); await page.getByRole("option", { name: /همراه تاریخچه دوم/ }).click();
    await expect(parent.locator(".history-playback__status")).toContainText("اشتراک همراه تاریخچه دوم"); expect(trackReads).toBe(beforeGrant + 1);
    await backAndSettle(page); await expect(parent).toHaveCount(0); await expect(page.locator("#v2-section-history")).toBeFocused();
    await expect(page).toHaveURL(/map_v2\?tab=history$/); await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
    expect(writes).toEqual([]); expect(errors).toEqual([]);
    await page.goBack(); await expect(page).toHaveURL(/sos-history$/);
  });
}

for (const width of [1280, 390]) {
  test(`held assignment verification withdraws mission navigation at its deadline at ${width}px`, async ({ page }) => {
    test.setTimeout(90_000); await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: "reduce" });
    await page.clock.install(); await installGpsFixture(page); await interceptServices(page, true, { mission: true });
    const errors: string[] = [], writes: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", request => { if (request.url().includes("/api/_user/") && request.method() !== "GET") writes.push(request.url()); });
    await page.goto("/_user/map_v2?tab=missions"); await page.locator("#mission-tool-route").click();
    await sendGpsFix(page, { lat: 35.74, lon: 51.44, accuracy: 10 });
    await page.getByRole("button", { name: "دریافت موقعیت و مسیر", exact: true }).click();
    await expect(page.getByText("۲ کیلومتر", { exact: true })).toBeVisible();
    const baselineWatches = await page.evaluate(() => window.__mapV2Gps.watches());
    await page.getByRole("button", { name: "شروع راهبری", exact: true }).click();
    const guidance = page.locator(".v2-mission-guidance"), search = page.getByRole("button", { name: "جست‌وجوی ایستگاه مأموریت" });
    await expect(guidance).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__mapV2Gps.watches())).toBe(baselineWatches + 1);
    await expect.poll(() => writes.filter(url => url.endsWith("/suggested-route")).length).toBe(1);
    const beforeWrites = [...writes];
    let release!: () => void, received = 0, replied = 0;
    const held = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/api/_user/sos/missions?**", async route => {
      received++; await held;
      await route.fulfill({ json: { ...emptyPage, items: [mission], total: 1, totalPages: 1 } }); replied++;
    });
    try {
      await page.clock.fastForward(31_000); await expect.poll(() => received).toBeGreaterThan(0);
      await page.clock.fastForward(11_000);
      await expect(guidance).toBeVisible(); await expect(search).toBeEnabled(); // Bounded in-flight window, not a false terminal status.
      await page.clock.fastForward(1100);
      await expect(guidance).toHaveCount(0); await expect(search).toHaveCount(0);
      await expect(page.locator("#mission-tool-route")).toHaveCount(0);
      await expect(page.getByRole("button", { name: /حادثه SOS، حادثه/ })).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => window.__mapV2Gps.watches())).toBe(0); // Both the private guidance and assignment-owned general publisher lose their reason.
      await expect(page.locator("#v2-section-history")).toBeDisabled();
      await expect(page.getByRole("alert").filter({ hasText: "وضعیت مأموریت تأیید نشد؛ اشتراک موقعیت متوقف شد" })).toBeVisible();
      const stoppedStarts = await page.evaluate(() => window.__mapV2Gps.starts());
      release(); await expect.poll(() => replied).toBeGreaterThan(0);
      await sendGpsFix(page, { lat: 35.73, lon: 51.43, accuracy: 10 });
      await expect(search).toHaveCount(0); await expect(page.locator("#mission-tool-route")).toHaveCount(0);
      expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(stoppedStarts);
      // Only a new verification can restore mission authorization, not the old held reply.
      await page.route("**/api/_user/sos/missions?**", route => route.fulfill({ json: { ...emptyPage, items: [mission], total: 1, totalPages: 1 } }));
      await page.getByRole("button", { name: "بررسی دوباره", exact: true }).click();
      await expect(search).toBeEnabled(); await expect(page.locator("#mission-tool-route")).toBeVisible();
      await expect(page.getByRole("button", { name: /حادثه SOS، حادثه/ })).toHaveCount(1);
      await expect(guidance).toHaveCount(0); // Assignment recovery is not consent to restart private navigation.
      // Fresh assignment authorization may restore its app-owned publisher, not private navigation.
      await expect.poll(() => page.evaluate(() => window.__mapV2Gps.watches())).toBe(baselineWatches);
      expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(stoppedStarts + baselineWatches);
      await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
      expect(writes).toEqual(beforeWrites); expect(errors).toEqual([]);
    } finally { release(); }
  });
}

test("server-confirmed acceptance supersedes a held pre-acceptance assignment check", async ({ page }) => {
  await page.clock.install(); await page.emulateMedia({ reducedMotion: "reduce" });
  await interceptServices(page, true, { offers: true }); await page.goto(`/_user/map_v2?offer=${offerId}`);
  const review = page.getByRole("button", { name: "بررسی پذیرش این مأموریت", exact: true });
  await expect(review).toBeVisible();
  let release!: () => void, received = 0, accepted = false, writes = 0, replied = 0;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/_user/sos/missions?**", async route => {
    if (accepted) return route.fulfill({ json: { ...emptyPage, items: [mission], total: 1, totalPages: 1 } });
    received++; await held; await route.fulfill({ json: emptyPage }); replied++;
  });
  await page.route(`**/proposals/${offerId}/accept`, route => {
    accepted = true; writes++; return route.fulfill({ json: { missionId } });
  });
  try {
    await page.clock.fastForward(31_000); await expect.poll(() => received).toBeGreaterThan(0);
    await review.click(); await page.getByRole("button", { name: "بله، می‌پذیرم", exact: true }).click();
    await expect.poll(() => writes).toBe(1);
    await expect(page.locator("#mission-tool-route")).toBeVisible();
    await expect(page.getByRole("button", { name: /حادثه SOS، حادثه/ })).toHaveCount(1);
    expect(replied).toBe(0); // Verification did not wait for the pre-commit read or its deadline.
    release(); await expect.poll(() => replied).toBeGreaterThan(0);
    await expect(page.locator("#mission-tool-route")).toBeVisible();
    await expect(page.getByRole("button", { name: /حادثه SOS، حادثه/ })).toHaveCount(1);
    await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1); expect(writes).toBe(1);
  } finally { release(); }
});

for (const width of [1280, 390]) {
  test(`requester paginated verification bounds assignment-owned GPS at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: "reduce" });
    await page.clock.install(); await installGpsFixture(page); await interceptServices(page);
    const requesterMission = { ...mission, requesterId: owner, rescuerId: offerId };
    const sibling = { ...requesterMission, id: "70000000-0000-4000-8000-000000000009" };
    let hold = false, received = 0, replied = 0, release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    const errors: string[] = [], writes: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", request => { if (request.url().includes("/api/_user/") && request.method() !== "GET") writes.push(request.url()); });
    await page.route("**/api/_user/sos/missions?**", async route => {
      const query = new URL(route.request().url()).searchParams;
      if (query.get("role") !== "requester") return route.fulfill({ json: emptyPage });
      const number = Number(query.get("page") || "1");
      if (number === 2 && hold) { received++; await held; replied++; }
      return route.fulfill({ json: { ...emptyPage, items: [number === 1 ? requesterMission : sibling], page: number, total: 2, totalPages: 2 } });
    });
    try {
      await page.goto("/_user/map_v2");
      await expect(page.locator("#v2-confirm-point")).toBeEnabled();
      // Realtime is deliberately unavailable here: this watch is App's assignment-owned general publisher.
      await expect.poll(() => page.evaluate(() => window.__mapV2Gps.watches())).toBe(1);
      const starts = await page.evaluate(() => window.__mapV2Gps.starts());
      const beforeWrites = [...writes]; hold = true;
      await page.clock.fastForward(31_000); await expect.poll(() => received).toBe(1);
      await page.clock.fastForward(11_000);
      expect(await page.evaluate(() => window.__mapV2Gps.watches())).toBe(1);
      await page.clock.fastForward(1100);
      await expect.poll(() => page.evaluate(() => window.__mapV2Gps.watches())).toBe(0);
      release(); await expect.poll(() => replied).toBe(1);
      await sendGpsFix(page, { lat: 35.73, lon: 51.43, accuracy: 10 });
      expect(await page.evaluate(() => window.__mapV2Gps.watches())).toBe(0);
      expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(starts);
      hold = false; await page.clock.fastForward(18_000); // Fresh periodic verification, not the stale second page.
      await expect.poll(() => page.evaluate(() => window.__mapV2Gps.watches())).toBe(1);
      expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(starts + 1);
      await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
      await expect(page.locator(".v2-mission-guidance")).toHaveCount(0);
      expect(writes).toEqual(beforeWrites); expect(errors).toEqual([]);
    } finally { release(); }
  });
}

async function coincidentSearchFixture(page: Page, missionMode = false) {
  await page.route("**/geocode?**", route => {
    const destination = new URL(route.request().url()).searchParams.get("q")?.includes("مقصد");
    const coordinates = missionMode ? [51.4501, 35.7501] : destination ? [51.42, 35.72] : [51.4, 35.7];
    return route.fulfill({ json: { type: "FeatureCollection", features: [1, 2].map(number => ({
      type: "Feature", geometry: { type: "Point", coordinates }, properties: {
        name: "پارک هم‌مکان", street: number === 1 ? "نشانی اول" : "نشانی دوم", city: "تهران", osm_id: number, osm_type: "N", osm_key: "leisure", osm_value: "park"
      }
    })) } });
  });
}
async function showCoincidentResults(page: Page, term: string, missionMode = false) {
  await page.getByRole("button", { name: missionMode ? "جست‌وجوی ایستگاه مأموریت" : "جست‌وجوی مکان یا آدرس", exact: true }).click();
  await page.getByRole("button", { name: "تمام نقشه", exact: true }).click();
  await page.getByRole("textbox", { name: "نام مکان یا خیابان" }).fill(term);
  await expect(page.getByRole("list", { name: "نتایج جست‌وجوی مکان", exact: true }).getByRole("button")).toHaveCount(2);
  await page.getByRole("button", { name: "نمایش نتایج روی نقشه", exact: true }).click();
  await expect(page.locator('.v2-map-marker[data-kind="search"]')).toHaveCount(1);
  await page.getByRole("button", { name: "۲ مکان نزدیک", exact: true }).click(); // Pointer hit target must not be under the trip/mission card.
}
async function openCoincidentChooser(page: Page) {
  const cluster = page.getByRole("button", { name: "۲ مکان نزدیک", exact: true });
  const chooser = page.getByRole("dialog", { name: "مکان‌های نزدیک", exact: true });
  // Camera-only keyboard activations zoom until the installed max, then open the chooser.
  // No result/route/write is selected by these repeated cluster activations.
  await expect(async () => {
    if (!await chooser.isVisible()) { await cluster.focus(); await cluster.press("Enter"); }
    await expect(chooser).toBeVisible({ timeout: 800 });
  }).toPass({ timeout: 12_000, intervals: [300] });
  await expect.poll(() => chooser.evaluate(element => element.contains(document.activeElement))).toBe(true);
  return { cluster, chooser };
}
for (const width of [1280, 390]) {
  test(`coincident search chooser preserves trip steps and keyboard Back focus at ${width}px`, async ({ page }) => {
    test.setTimeout(90_000); await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: width === 390 ? "reduce" : "no-preference" });
    await installGpsFixture(page); await interceptServices(page); await coincidentSearchFixture(page);
    const errors: string[] = [], writes: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", request => { if (request.url().includes("/api/_user/") && request.method() !== "GET") writes.push(request.url()); });
    await seedWorkspaceBack(page, "/_user/map_v2?custom=keep");
    await showCoincidentResults(page, "پارک"); const { cluster, chooser } = await openCoincidentChooser(page);
    await expect(page.getByRole("heading", { name: "از کجا حرکت می‌کنید؟" })).toBeVisible();
    await expect(chooser.getByRole("list", { name: "مکان‌های نزدیک روی نقشه", exact: true }).getByRole("button")).toHaveCount(2);
    const box = await cluster.boundingBox(); expect(box!.width).toBeGreaterThanOrEqual(44); expect(box!.height).toBeGreaterThanOrEqual(44);
    await expectAccessible(page, "coincident search chooser");
    await backAndSettle(page); await expect(chooser).toHaveCount(0); await expect(cluster).toBeFocused();
    await expect(page).toHaveURL(/map_v2\?custom=keep$/);
    await cluster.press("Space"); await expect(chooser).toBeVisible();
    await expect.poll(() => chooser.evaluate(element => element.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Escape"); await expect(chooser).toHaveCount(0); await expect(cluster).toBeFocused();
    await cluster.press("Enter"); await expect(chooser).toBeVisible();
    await chooser.getByRole("button", { name: "بستن", exact: true }).click();
    await expect(chooser).toHaveCount(0); await expect(cluster).toBeFocused();
    await cluster.press("Space"); await chooser.getByRole("button", { name: /نشانی اول/ }).focus(); await page.keyboard.press("Space");
    await expect(chooser).toHaveCount(0); await expect(page.getByRole("heading", { name: "کجا می‌خواهید بروید؟" })).toBeVisible();
    await expect(page.locator('.v2-map-marker[data-kind="origin"]')).toHaveCount(1);
    await expect(page.getByRole("button", { name: "جست‌وجوی مکان یا آدرس", exact: true })).toBeFocused();
    await showCoincidentResults(page, "مقصد"); const destination = await openCoincidentChooser(page);
    await destination.chooser.getByRole("button", { name: /نشانی دوم/ }).focus(); await page.keyboard.press("Enter");
    await expect(destination.chooser).toHaveCount(0); await expect(page.locator('.v2-map-marker[data-kind="destination"]')).toHaveCount(1);
    await expect(page.locator("#map-point-route-sheet")).toBeFocused();
    await expect(page.locator('.v2-map-marker[data-kind="search"]')).toHaveCount(0);
    await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
    expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(0); expect(writes).toEqual([]); expect(errors).toEqual([]);
  });
  test(`coincident mission search still requires explicit stop consent at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 }); await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: "reduce" });
    await installGpsFixture(page); await interceptServices(page, true, { mission: true }); await coincidentSearchFixture(page, true);
    await seedWorkspaceBack(page, "/_user/map_v2?tab=missions");
    await showCoincidentResults(page, "پارک", true); const { chooser } = await openCoincidentChooser(page);
    const starts = await page.evaluate(() => window.__mapV2Gps.starts());
    await chooser.getByRole("button", { name: /نشانی دوم/ }).focus(); await page.keyboard.press("Enter");
    const consent = page.getByRole("dialog", { name: "افزودن ایستگاه به مأموریت؟", exact: true });
    await expect(consent).toBeVisible(); await expect(chooser).toHaveCount(0);
    await expect.poll(() => consent.evaluate(element => element.contains(document.activeElement))).toBe(true);
    await expect(page.getByRole("button", { name: /حادثه SOS، حادثه/ })).toHaveCount(1);
    await consent.getByRole("button", { name: "افزودن ایستگاه میانی", exact: true }).click();
    await page.locator(".mission-route__route-details > summary").click();
    await expect(page.getByRole("button", { name: "ویرایش ایستگاه‌ها؛ ۱ مورد", exact: true })).toBeVisible();
    await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
    expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(starts);
  });
}

async function missionPhotoFixture(page: Page, onRead: (number: number) => Promise<void> = async () => {}) {
  let reads = 0;
  await page.route(`**/missions/${missionId}/brief`, route => route.fulfill({ json: {
    missionId, sosRequestId: offerId, requesterName: "photo_requester", incidentTypeName: "حادثهٔ دارای تصویر",
    description: "شرح حادثهٔ آزمایشی برای بررسی نمایش تصویر", incident, hasPhoto: true
  } }));
  await page.route(`**/requests/${offerId}/photo-access`, async route => {
    const number = ++reads; await onRead(number);
    await route.fulfill({ json: { url: `/uploads/map-v2-photo.svg?ticket=${number}`, expiresAt: new Date(Date.now() + 60_000).toISOString() } });
  });
  await page.route("**/api/uploads/map-v2-photo.svg?**", route => route.fulfill({ contentType: "image/svg+xml", body:
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480" fill="#20756d"/><circle cx="320" cy="240" r="100" fill="#fff"/></svg>' }));
  return () => reads;
}
for (const width of [1280, 390]) {
  test(`mission photo viewer Back Escape and Close preserve information and focus at ${width}px`, async ({ page }) => {
    test.setTimeout(90_000); await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: width === 390 ? "reduce" : "no-preference" });
    await installGpsFixture(page); await interceptServices(page, true, { mission: true }); const reads = await missionPhotoFixture(page);
    const writes: string[] = [], errors: string[] = [];
    page.on("request", request => { if (request.url().includes("/api/_user/") && request.method() !== "GET") writes.push(request.url()); });
    page.on("pageerror", error => errors.push(error.message));
    await seedWorkspaceBack(page, "/_user/map_v2?tab=missions&custom=keep"); await page.locator("#mission-tool-status").click();
    const thumbnail = page.getByRole("button", { name: "نمایش تصویر حادثه در اندازهٔ بزرگ", exact: true });
    await expect(thumbnail).toBeVisible();
    await expect.poll(() => thumbnail.locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(640);
    const starts = await page.evaluate(() => window.__mapV2Gps.starts());
    await thumbnail.focus(); await thumbnail.press("Enter");
    const viewer = page.getByRole("dialog", { name: "تصویر حادثه", exact: true });
    await expect(viewer).toBeVisible(); await expectAccessible(page, "mission photo viewer");
    await backAndSettle(page); await expect(viewer).toHaveCount(0); await expect(thumbnail).toBeFocused();
    await expect(page.locator("#mission-status-panel")).toBeVisible(); await expect(page).toHaveURL(/custom=keep/);
    await thumbnail.press("Space"); await expect(viewer).toBeVisible();
    await expect.poll(() => viewer.evaluate(element => element.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Escape"); await expect(viewer).toHaveCount(0); await expect(thumbnail).toBeFocused();
    await thumbnail.press("Enter"); await expect(viewer).toBeVisible();
    await viewer.getByRole("button", { name: "بستن تصویر حادثه", exact: true }).click();
    await expect(viewer).toHaveCount(0); await expect(thumbnail).toBeFocused();
    expect(reads()).toBe(1); expect(writes).toEqual([]); expect(errors).toEqual([]);
    expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(starts);
    await expect(page.getByRole("button", { name: /حادثه SOS، حادثه/ })).toHaveCount(1);
    await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
    await backAndSettle(page); await expect(page.locator("#mission-status-panel")).toHaveCount(0);
    await expect(page.locator("#mission-tool-status")).toBeFocused();
    await page.goBack(); await expect(page).toHaveURL(/sos-history$/);
  });
  test(`Back cancels a held photo opening intent without losing mission information at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 }); await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: "reduce" });
    await page.clock.install(); await installGpsFixture(page); await interceptServices(page, true, { mission: true });
    const writes: string[] = [], errors: string[] = [];
    page.on("request", request => { if (request.url().includes("/api/_user/") && request.method() !== "GET") writes.push(request.url()); });
    page.on("pageerror", error => errors.push(error.message));
    let release!: () => void; const held = new Promise<void>(resolve => { release = resolve; });
    const reads = await missionPhotoFixture(page, number => number === 2 ? held : Promise.resolve());
    await seedWorkspaceBack(page, "/_user/map_v2?tab=missions"); await page.locator("#mission-tool-status").click();
    const thumbnail = page.getByRole("button", { name: "نمایش تصویر حادثه در اندازهٔ بزرگ", exact: true });
    await expect(thumbnail).toBeVisible(); const starts = await page.evaluate(() => window.__mapV2Gps.starts());
    try {
      await page.clock.fastForward(46_000); await thumbnail.click(); await expect.poll(reads).toBe(2);
      await expect(thumbnail).toBeDisabled(); await backAndSettle(page);
      await expect(thumbnail).toBeEnabled(); await expect(page.locator("#mission-status-panel")).toBeVisible();
      release(); await expect(thumbnail.locator("img")).toHaveAttribute("src", /ticket=2$/);
      await expect(page.getByRole("dialog", { name: "تصویر حادثه", exact: true })).toHaveCount(0);
      await thumbnail.click(); const viewer = page.getByRole("dialog", { name: "تصویر حادثه", exact: true });
      await expect(viewer).toBeVisible(); await backAndSettle(page); await expect(viewer).toHaveCount(0); await expect(thumbnail).toBeFocused();
      expect(reads()).toBe(2); expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(starts);
      await thumbnail.click(); await expect(viewer).toBeVisible();
      let failedReads = 0;
      await page.route("**/api/_user/sos/missions?**", route => { failedReads++; return route.fulfill({ status: 503, json: { error: true, code: "UNAVAILABLE", message: "offline" } }); });
      await page.clock.fastForward(31_000); // Cross a complete poll interval regardless of clock fast-forward timer coalescing.
      await expect.poll(() => failedReads).toBeGreaterThan(0);
      await expect(viewer).toHaveCount(0); await expect(thumbnail).toHaveCount(0);
      await expect(page.locator("#mission-tool-status")).toHaveCount(0);
      await page.route("**/api/_user/sos/missions?**", route => route.fulfill({ json: { ...emptyPage, items: [mission], total: 1, totalPages: 1 } }));
      await page.getByRole("button", { name: "بررسی دوباره", exact: true }).click();
      await expect(page.locator("#mission-tool-status")).toBeVisible(); await expect(viewer).toHaveCount(0);
      expect(reads()).toBe(2); expect(writes).toEqual([]); expect(errors).toEqual([]);
      await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
    } finally { release(); }
  });
}

for (const width of [1280, 390]) {
  test(`mission more-actions Back Escape and explicit cancellation handoff at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: width === 390 ? "reduce" : "no-preference" });
    await installGpsFixture(page); await interceptServices(page, true, { mission: true });
    const writes: string[] = [], errors: string[] = []; let reasonReads = 0;
    page.on("request", request => { if (request.url().includes("/api/_user/") && request.method() !== "GET") writes.push(request.url()); });
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/sos/cancellation-reasons?**", route => {
      reasonReads++; return route.fulfill({ json: [{ id: "88888888-8888-4888-8888-888888888888", type: "rescuer", key: "test_reason",
        label: "آزمایشی", labelFa: "آزمایشی", requiresCustomText: false, isActive: true }] });
    });
    await seedWorkspaceBack(page, "/_user/map_v2?tab=missions&custom=keep");
    const trigger = page.getByRole("button", { name: "گزینه‌های بیشتر مأموریت", exact: true });
    const item = page.getByText("قادر به ادامه نیستم", { exact: true });
    const starts = await page.evaluate(() => window.__mapV2Gps.starts());
    const phase = await page.locator(".mission-desk__phase-copy").innerText();
    await trigger.focus(); await trigger.press("Enter"); await expect(item).toBeVisible();
    await expectAccessible(page, "mission more-actions menu");
    await backAndSettle(page); await expect(item).not.toBeVisible(); await expect(trigger).toBeFocused();
    expect(reasonReads).toBe(0); await expect(page).toHaveURL(/custom=keep/);
    await trigger.press("Space"); await expect(item).toBeVisible();
    await trigger.press("ArrowDown"); await expect.poll(() => item.evaluate(element => element.closest(".v-overlay__content")?.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Escape"); await expect(item).not.toBeVisible(); await expect(trigger).toBeFocused();
    await trigger.press("Enter"); await expect(item).toBeVisible(); await item.click();
    const dialog = page.getByRole("dialog"); await expect(dialog).toBeVisible();
    await expect(page.getByRole("radio", { name: "آزمایشی", exact: true })).toBeVisible();
    await expect.poll(() => dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
    expect(reasonReads).toBe(1); await expect(item).not.toBeVisible();
    await backAndSettle(page); await expect(dialog).toHaveCount(0); await expect(trigger).toBeFocused();
    expect(await page.locator(".mission-desk__phase-copy").innerText()).toBe(phase);
    expect(writes).toEqual([]); expect(errors).toEqual([]); expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(starts);
    await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
    await page.goBack(); await expect(page).toHaveURL(/sos-history$/);
  });
  test(`mission more-actions withdraws on verification loss without reopening at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 }); await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: "reduce" });
    await page.clock.install(); await installGpsFixture(page); await interceptServices(page, true, { mission: true });
    let failedReads = 0, reasonReads = 0; const writes: string[] = [], errors: string[] = [];
    page.on("request", request => { if (request.url().includes("/api/_user/") && request.method() !== "GET") writes.push(request.url()); });
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/sos/cancellation-reasons?**", route => { reasonReads++; return route.fulfill({ json: [] }); });
    await seedWorkspaceBack(page, "/_user/map_v2?tab=missions");
    const trigger = page.getByRole("button", { name: "گزینه‌های بیشتر مأموریت", exact: true });
    const item = page.getByText("قادر به ادامه نیستم", { exact: true });
    await trigger.click(); await expect(item).toBeVisible();
    await page.route("**/api/_user/sos/missions?**", route => { failedReads++; return route.fulfill({ status: 503, json: { error: true, code: "UNAVAILABLE", message: "offline" } }); });
    await page.clock.fastForward(31_000); await expect.poll(() => failedReads).toBeGreaterThan(0);
    await expect(item).not.toBeVisible(); await expect(trigger).not.toBeVisible();
    await page.route("**/api/_user/sos/missions?**", route => route.fulfill({ json: { ...emptyPage, items: [mission], total: 1, totalPages: 1 } }));
    await page.getByRole("button", { name: "بررسی دوباره", exact: true }).click();
    await expect(trigger).toBeVisible(); await expect(trigger).toBeEnabled(); await expect(item).not.toBeVisible();
    const starts = await page.evaluate(() => window.__mapV2Gps.starts());
    await trigger.click(); await expect(item).toBeVisible(); await backAndSettle(page); await expect(trigger).toBeFocused();
    expect(reasonReads).toBe(0); expect(writes).toEqual([]); expect(errors).toEqual([]);
    expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(starts);
    await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
  });
}

for (const width of [1280, 390]) {
  test(`saved-place create rename delete dialogs preserve Back Escape and focus at ${width}px`, async ({ page }) => {
    test.setTimeout(90_000); await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: width === 390 ? "reduce" : "no-preference" });
    await installGpsFixture(page); await interceptServices(page);
    const writes: string[] = [], errors: string[] = [];
    page.on("request", request => { if (request.url().includes("/api/_user/") && request.method() !== "GET") writes.push(request.url()); });
    page.on("pageerror", error => errors.push(error.message));
    await seedWorkspaceBack(page, "/_user/map_v2?custom=keep");
    await page.locator(".v2-saved-places summary").click();
    const create = page.getByRole("button", { name: "ذخیرهٔ نقطهٔ زیر پین", exact: true });
    const dialog = page.getByRole("dialog"), label = page.getByRole("textbox", { name: "نام مکان", exact: true });
    const starts = await page.evaluate(() => window.__mapV2Gps.starts());
    await create.click(); await label.fill("ذخیره نشود"); await expectAccessible(page, "saved-place create dialog");
    await backAndSettle(page); await expect(dialog).toHaveCount(0); await expect(create).toBeFocused();
    await create.press("Enter"); await expect(label).toHaveValue(""); await label.fill("خانه");
    await label.press("Enter"); await expect(dialog).toHaveCount(0); await expect(create).toBeFocused();
    const rename = page.getByRole("button", { name: "تغییر نام خانه", exact: true });
    await rename.click(); await expect(label).toHaveValue("خانه"); await label.fill("لغو تغییر");
    await page.keyboard.press("Escape"); await expect(dialog).toHaveCount(0); await expect(rename).toBeFocused();
    await rename.press("Enter"); await expect(label).toHaveValue("خانه"); await label.fill("کار");
    await dialog.getByRole("button", { name: "ذخیره", exact: true }).click(); await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("button", { name: "تغییر نام کار", exact: true })).toBeFocused();
    const remove = page.getByRole("button", { name: "حذف کار", exact: true });
    await remove.click(); await dialog.getByRole("button", { name: "انصراف", exact: true }).click();
    await expect(dialog).toHaveCount(0); await expect(remove).toBeFocused();
    await remove.press("Enter"); await expectAccessible(page, "saved-place delete dialog");
    await dialog.getByRole("button", { name: "حذف مکان", exact: true }).click(); await expect(dialog).toHaveCount(0);
    await expect(page.locator(".v2-saved-places summary")).toBeFocused(); await expect(remove).toHaveCount(0);
    expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? "[]"), `borobiya:saved-places:${owner}`)).toEqual([]);
    expect(writes).toEqual([]); expect(errors).toEqual([]); expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(starts);
    await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1); await expect(page).toHaveURL(/custom=keep/);
    await page.goBack(); await expect(page).toHaveURL(/sos-history$/);
  });
  test(`saved-place storage retry and verification withdrawal fence drafts at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 }); await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: "reduce" });
    await page.clock.install(); await installGpsFixture(page); await interceptServices(page);
    const writes: string[] = [], errors: string[] = [];
    page.on("request", request => { if (request.url().includes("/api/_user/") && request.method() !== "GET") writes.push(request.url()); });
    page.on("pageerror", error => errors.push(error.message));
    await seedWorkspaceBack(page); await page.locator(".v2-saved-places summary").click();
    await page.evaluate(() => {
      const target = window as typeof window & { __denySavedPlaces: boolean }; target.__denySavedPlaces = true;
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key, value) {
        if (target.__denySavedPlaces && key.startsWith("borobiya:saved-places:")) throw new DOMException("denied", "QuotaExceededError");
        return original.call(this, key, value);
      };
    });
    const create = page.getByRole("button", { name: "ذخیرهٔ نقطهٔ زیر پین", exact: true });
    const dialog = page.getByRole("dialog"), label = page.getByRole("textbox", { name: "نام مکان", exact: true });
    const starts = await page.evaluate(() => window.__mapV2Gps.starts());
    await create.click(); await label.fill("پارک"); await label.press("Enter");
    await expect(dialog).toBeVisible(); await expect(label).toHaveValue("پارک"); await expect(dialog.getByRole("alert").filter({ hasText: "ذخیرهٔ مکان ممکن نشد" })).toBeVisible();
    expect(await page.evaluate(key => localStorage.getItem(key), `borobiya:saved-places:${owner}`)).toBeNull();
    await page.evaluate(() => { (window as typeof window & { __denySavedPlaces: boolean }).__denySavedPlaces = false; });
    await dialog.getByRole("button", { name: "ذخیره", exact: true }).click(); await expect(dialog).toHaveCount(0); await expect(create).toBeFocused();
    const before = await page.evaluate(key => localStorage.getItem(key), `borobiya:saved-places:${owner}`);
    await page.getByRole("button", { name: "تغییر نام پارک", exact: true }).click(); await label.fill("پیش‌نویس خصوصی");
    let failedReads = 0;
    await page.route("**/api/_user/sos/missions?**", route => { failedReads++; return route.fulfill({ status: 503, json: { error: true, code: "UNAVAILABLE", message: "offline" } }); });
    await page.clock.fastForward(31_000); await expect.poll(() => failedReads).toBeGreaterThan(0);
    await expect(dialog).toHaveCount(0); await expect(create).toHaveCount(0);
    await page.route("**/api/_user/sos/missions?**", route => route.fulfill({ json: emptyPage }));
    await page.getByRole("button", { name: "بررسی دوباره", exact: true }).click(); await expect(page.locator(".v2-saved-places summary")).toBeVisible(); await expect(dialog).toHaveCount(0);
    // The locked picker may remount its native details element closed.
    const summary = page.locator(".v2-saved-places summary");
    if (!(await page.locator(".v2-saved-places").evaluate((element: HTMLDetailsElement) => element.open))) await summary.click();
    await page.getByRole("button", { name: "تغییر نام پارک", exact: true }).click(); await expect(label).toHaveValue("پارک");
    await backAndSettle(page); await expect(dialog).toHaveCount(0);
    expect(await page.evaluate(key => localStorage.getItem(key), `borobiya:saved-places:${owner}`)).toBe(before);
    await page.evaluate(() => { (window as typeof window & { __denySavedPlaces: boolean }).__denySavedPlaces = true; });
    await page.getByRole("button", { name: "حذف پارک", exact: true }).click();
    await dialog.getByRole("button", { name: "حذف مکان", exact: true }).click();
    await expect(dialog.getByRole("alert").filter({ hasText: "ذخیرهٔ مکان ممکن نشد" })).toBeVisible();
    expect(await page.evaluate(key => localStorage.getItem(key), `borobiya:saved-places:${owner}`)).toBe(before);
    await expectAccessible(page, "saved-place failed delete retry");
    await page.evaluate(() => { (window as typeof window & { __denySavedPlaces: boolean }).__denySavedPlaces = false; });
    await dialog.getByRole("button", { name: "حذف مکان", exact: true }).click(); await expect(dialog).toHaveCount(0); await expect(summary).toBeFocused();
    expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? "[]"), `borobiya:saved-places:${owner}`)).toEqual([]);
    expect(writes).toEqual([]); expect(errors).toEqual([]); expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(starts);
    await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
  });
}

async function planChoiceTrip(page: Page) {
  await seedWorkspaceBack(page, "/_user/map_v2?custom=keep"); await page.locator("#v2-confirm-point").click();
  await page.getByRole("button", { name: "جست‌وجوی مکان یا آدرس" }).click();
  await page.getByRole("textbox", { name: "نام مکان یا خیابان" }).fill("پارک");
  await page.getByRole("button", { name: /پارک نمونه/ }).click();
  await page.getByRole("button", { name: "سفر", exact: true }).click();
  await expect(page.getByText("۲ کیلومتر", { exact: true })).toBeVisible();
}
for (const width of [1280, 390]) {
  test(`trip route and transport choices cancel accept and restore plan focus at ${width}px`, async ({ page }) => {
    test.setTimeout(90_000); await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: width === 390 ? "reduce" : "no-preference" });
    await installGpsFixture(page); await interceptServices(page);
    const writes: string[] = [], errors: string[] = []; let routeReads = 0;
    page.on("request", request => { if (new URL(request.url()).pathname === "/route") routeReads++;
      if (request.url().includes("/api/_user/") && request.method() !== "GET") writes.push(request.url()); });
    page.on("pageerror", error => errors.push(error.message)); await planChoiceTrip(page);
    const baseline = routeReads, starts = await page.evaluate(() => window.__mapV2Gps.starts()); expect(baseline).toBeGreaterThan(0);
    const routeTrigger = page.getByRole("button", { name: /انتخاب مسیر دیگر/ });
    const routeSheet = page.locator("#map-point-route-choices-sheet"), plan = page.locator("#map-point-route-sheet");
    await routeTrigger.click(); await expect(routeSheet).toBeFocused(); await expectAccessible(page, "trip route alternatives");
    await page.getByRole("button", { name: /مسیر ۲ مسیر جایگزین/ }).click();
    await backAndSettle(page); await expect(routeSheet).toHaveCount(0); await expect(plan).toBeFocused();
    await expect(page.getByText("۲ کیلومتر", { exact: true })).toBeVisible();
    await routeTrigger.click(); await page.getByRole("button", { name: /مسیر ۲ مسیر جایگزین/ }).click();
    await page.getByRole("button", { name: "تأیید مسیر انتخابی", exact: true }).click();
    await expect(plan).toBeFocused(); await expect(page.getByText("۲٫۵ کیلومتر", { exact: true })).toBeVisible();
    await routeTrigger.click(); await page.getByRole("button", { name: /مسیر ۱ سریع‌ترین/ }).click(); await page.keyboard.press("Escape");
    await expect(plan).toBeFocused(); await expect(page.getByText("۲٫۵ کیلومتر", { exact: true })).toBeVisible();
    const transport = page.getByRole("button", { name: /انتخاب وسیلهٔ دیگر/ }), transportSheet = page.locator("#map-point-transport-choices-sheet");
    await transport.click(); await expect(transportSheet).toBeFocused(); await expectAccessible(page, "trip transport choices");
    await transportSheet.getByRole("button", { name: "پیاده", exact: true }).click(); await backAndSettle(page);
    await expect(plan).toBeFocused(); expect(routeReads).toBe(baseline);
    await transport.click(); await expect(transportSheet.getByRole("button", { name: /خودرو/ })).toHaveAttribute("aria-pressed", "true");
    await transportSheet.getByRole("button", { name: "پیاده", exact: true }).click();
    await page.getByRole("button", { name: "تأیید وسیلهٔ انتخابی", exact: true }).click(); await expect(transportSheet).toHaveCount(0); await expect(plan).toBeFocused();
    await expect.poll(() => routeReads).toBe(baseline + 1);
    expect(writes).toEqual([]); expect(errors).toEqual([]); expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(starts);
    await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1); await expect(page).toHaveURL(/custom=keep/);
  });
  test(`trip choices withdraw without resurrecting previews on verification loss at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 }); await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: "reduce" });
    await page.clock.install(); await installGpsFixture(page); await interceptServices(page);
    let failedReads = 0, routeReads = 0; const writes: string[] = [], errors: string[] = [];
    page.on("request", request => { if (new URL(request.url()).pathname === "/route") routeReads++;
      if (request.url().includes("/api/_user/") && request.method() !== "GET") writes.push(request.url()); });
    page.on("pageerror", error => errors.push(error.message)); await planChoiceTrip(page);
    const baseline = routeReads, starts = await page.evaluate(() => window.__mapV2Gps.starts()); expect(baseline).toBeGreaterThan(0);
    await page.getByRole("button", { name: /انتخاب مسیر دیگر/ }).click();
    await page.getByRole("button", { name: /مسیر ۲ مسیر جایگزین/ }).click();
    await page.route("**/api/_user/sos/missions?**", route => { failedReads++; return route.fulfill({ status: 503, json: { error: true, code: "UNAVAILABLE", message: "offline" } }); });
    await page.clock.fastForward(31_000); await expect.poll(() => failedReads).toBeGreaterThan(0);
    await expect(page.locator("#map-point-route-choices-sheet")).toHaveCount(0);
    await page.route("**/api/_user/sos/missions?**", route => route.fulfill({ json: emptyPage }));
    await page.getByRole("button", { name: "بررسی دوباره", exact: true }).click();
    await expect(page.locator("#v2-confirm-point")).toBeEnabled();
    await expect(page.locator("#map-point-route-choices-sheet")).toHaveCount(0);
    await expect(page.locator("#map-point-transport-choices-sheet")).toHaveCount(0);
    await expect(page.locator(".v2-map-marker[data-kind=destination]")).toHaveCount(0);
    expect(routeReads).toBe(baseline); expect(writes).toEqual([]); expect(errors).toEqual([]);
    expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(starts); await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
  });
}

for (const width of [1280, 390]) {
  for (const kind of ["brief", "photo"] as const) {
    test(`mission information ${kind} deadline releases loading and permits explicit retry at ${width}px`, async ({ page }) => {
      test.setTimeout(90_000); await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: "reduce" });
      await page.clock.install(); await installGpsFixture(page); await interceptServices(page, true, { mission: true });
      let release!: () => void; const held = new Promise<void>(resolve => { release = resolve; });
      let briefReads = 0; const photoReads = await missionPhotoFixture(page, number => kind === "photo" && number === 1 ? held : Promise.resolve());
      if (kind === "brief") await page.route(`**/missions/${missionId}/brief`, async route => {
        const number = ++briefReads; if (number === 1) await held;
        await route.fulfill({ json: { missionId, sosRequestId: offerId, requesterName: "photo_requester", incidentTypeName: number === 1 ? "اطلاعات قدیمی" : "اطلاعات تازه",
          description: "شرح حادثهٔ آزمایشی برای بررسی مهلت دریافت", incident, hasPhoto: true } });
      });
      const writes: string[] = [], errors: string[] = [];
      page.on("request", request => { if (request.url().includes("/api/_user/") && request.method() !== "GET") writes.push(request.url()); });
      page.on("pageerror", error => errors.push(error.message));
      await seedWorkspaceBack(page, "/_user/map_v2?tab=missions&custom=keep"); await page.locator("#mission-tool-status").click();
      const panel = page.locator("#mission-status-panel"), info = panel.locator(".mission-brief");
      const spinner = info.getByRole("status").filter({ hasText: kind === "brief" ? "در حال دریافت اطلاعات حادثه" : "در حال دریافت تصویر" });
      const thumbnail = page.getByRole("button", { name: "نمایش تصویر حادثه در اندازهٔ بزرگ", exact: true });
      await expect(spinner).toBeVisible(); await expect.poll(() => kind === "brief" ? briefReads : photoReads()).toBe(1);
      const starts = await page.evaluate(() => window.__mapV2Gps.starts());
      try {
        await page.clock.fastForward(11_000); await expect(spinner).toBeVisible();
        await page.clock.fastForward(1_100); await expect(spinner).toHaveCount(0);
        const alert = info.getByRole("alert").filter({ hasText: kind === "brief" ? "اطلاعات حادثه در دسترس نیست" : "دریافت تصویر ممکن نشد" });
        await expect(alert).toBeVisible(); await expectAccessible(page, `mission ${kind} timeout retry`);
        await expect(panel).toBeVisible(); await expect(page.getByRole("button", { name: /حادثه SOS، حادثه/ })).toHaveCount(1);
        await alert.getByRole("button", { name: "تلاش دوباره", exact: true }).click();
        await expect(thumbnail).toBeVisible(); await expect.poll(() => thumbnail.locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(640);
        if (kind === "brief") { expect(briefReads).toBe(2); await expect(info).toContainText("اطلاعات تازه"); }
        else expect(photoReads()).toBe(2);
        release(); await page.clock.fastForward(1_000);
        await expect(page.getByRole("dialog", { name: "تصویر حادثه", exact: true })).toHaveCount(0);
        await expect(info).not.toContainText("اطلاعات قدیمی");
        await thumbnail.click(); await expect(page.getByRole("dialog", { name: "تصویر حادثه", exact: true })).toBeVisible();
        await backAndSettle(page); await expect(thumbnail).toBeFocused();
        expect(photoReads()).toBe(kind === "brief" ? 1 : 2); expect(writes).toEqual([]); expect(errors).toEqual([]);
        expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(starts);
        await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1); await expect(page).toHaveURL(/custom=keep/);
      } finally { release(); }
    });
  }
}

for (const width of [1280, 390]) {
  for (const action of ["timeout", "dismiss"] as const) {
    test(`mission cancellation reasons ${action} keeps retry explicit and rejects late choices at ${width}px`, async ({ page }) => {
      test.setTimeout(90_000); await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: "reduce" });
      await page.clock.install(); await installGpsFixture(page); await interceptServices(page, true, { mission: true });
      let release!: () => void, reads = 0; const held = new Promise<void>(resolve => { release = resolve; });
      await page.route("**/sos/cancellation-reasons?**", async route => {
        const number = ++reads; if (number === 1) await held;
        await route.fulfill({ json: [{ id: "88888888-8888-4888-8888-888888888888", type: "rescuer", key: "test_reason",
          label: "Test", labelFa: number === 1 ? "دلیل قدیمی" : "دلیل تازه", requiresCustomText: false, isActive: true }] });
      });
      const writes: string[] = [], errors: string[] = [];
      page.on("request", request => { if (request.url().includes("/api/_user/") && request.method() !== "GET") writes.push(request.url()); });
      page.on("pageerror", error => errors.push(error.message)); await seedWorkspaceBack(page, "/_user/map_v2?tab=missions&custom=keep");
      const trigger = page.getByRole("button", { name: "گزینه‌های بیشتر مأموریت", exact: true });
      await trigger.click(); await page.getByText("قادر به ادامه نیستم", { exact: true }).click();
      const dialog = page.getByRole("dialog"), spinner = dialog.getByRole("progressbar", { name: "دریافت دلایل لغو", exact: true });
      const confirm = dialog.getByRole("button", { name: "ثبت ناتوانی و آگاه‌سازی مرکز", exact: true });
      await expect.poll(() => reads).toBe(1); await expect(spinner).toBeVisible(); await expect(confirm).toBeDisabled();
      const starts = await page.evaluate(() => window.__mapV2Gps.starts());
      try {
        if (action === "timeout") {
          await page.clock.fastForward(11_000); await expect(spinner).toBeVisible();
          await page.clock.fastForward(1_100); await expect(spinner).toHaveCount(0);
          await expect(dialog.getByRole("alert").filter({ hasText: "دریافت دلایل ممکن نشد" })).toBeVisible();
          await expect(confirm).toBeDisabled(); expect(reads).toBe(1); await expectAccessible(page, "mission reason timeout retry");
          await dialog.getByRole("button", { name: "دریافت دوبارهٔ دلایل", exact: true }).click();
        } else {
          await backAndSettle(page); await expect(dialog).toHaveCount(0); await expect(trigger).toBeFocused();
          await trigger.click(); await page.getByText("قادر به ادامه نیستم", { exact: true }).click();
        }
        const reason = dialog.getByRole("radio", { name: "دلیل تازه", exact: true });
        await expect(reason).toBeVisible(); await expect(confirm).toBeDisabled(); expect(reads).toBe(2);
        await expect.poll(() => dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
        release(); await page.clock.fastForward(1_000); await expect(dialog.getByRole("radio", { name: "دلیل قدیمی", exact: true })).toHaveCount(0);
        await reason.check(); await expect(confirm).toBeEnabled(); await expectAccessible(page, "mission current cancellation reasons");
        await backAndSettle(page); await expect(dialog).toHaveCount(0); await expect(trigger).toBeFocused();
        expect(writes).toEqual([]); expect(errors).toEqual([]); expect(reads).toBe(2);
        expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(starts);
        await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1); await expect(page).toHaveURL(/custom=keep/);
      } finally { release(); }
    });
  }
}

for (const width of [1280, 390]) {
  test(`mission desk list deadline releases refresh and requires explicit verification at ${width}px`, async ({ page }) => {
    test.setTimeout(90_000); await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: "reduce" });
    await page.clock.install(); await installGpsFixture(page); await interceptServices(page, true, { mission: true });
    await seedWorkspaceBack(page, "/_user/map_v2?tab=missions&custom=list");
    const refresh = page.getByRole("button", { name: "تازه‌سازی وضعیت مأموریت", exact: true });
    const advance = page.getByRole("button", { name: "شروع حرکت؛ در راه هستم", exact: true });
    await expect(advance).toBeEnabled(); await expect(refresh).toBeEnabled();
    // After initial app-owned assignment verification, control only the next UI refresh.
    let reads = 0, release!: () => void; const held = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/_user/sos/missions?**", async route => {
      if (new URL(route.request().url()).searchParams.get("role") !== "rescuer") return route.fallback();
      const attempt = ++reads; if (attempt === 1) await held;
      await route.fulfill({ json: attempt === 1 ? emptyPage : { ...emptyPage, items: [mission], total: 1, totalPages: 1 } });
    });
    const errors: string[] = [], writes: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", request => { if (request.url().includes("/api/_user/") && request.method() !== "GET") writes.push(request.url()); });
    const starts = await page.evaluate(() => window.__mapV2Gps.starts());
    const notice = page.getByText("در حال تأیید وضعیت از سرور؛ تغییر مرحله متوقف است.", { exact: true });
    try {
      await refresh.click(); await expect.poll(() => reads).toBe(1); await expect(notice).toBeVisible(); await expect(advance).toBeDisabled();
      await page.clock.fastForward(11_000); await expect(notice).toBeVisible();
      await page.clock.fastForward(1_100); await expect(notice).toHaveCount(0);
      const failed = page.getByRole("alert").filter({ hasText: "وضعیت تازهٔ مأموریت تأیید نشد." });
      await expect(failed).toBeVisible(); await expect(advance).toHaveCount(0); expect(reads).toBe(1);
      await expectAccessible(page, "mission desk list timeout");
      await failed.getByRole("button", { name: "بررسی دوبارهٔ وضعیت", exact: true }).click();
      await expect(advance).toBeEnabled(); expect(reads).toBe(2); await expect(refresh).toBeFocused();
      release(); await page.clock.fastForward(1_000);
      await expect(advance).toBeEnabled(); await expect(failed).toHaveCount(0); expect(reads).toBe(2);
      await expectAccessible(page, "mission desk explicit verification recovered");
      expect(writes).toEqual([]); expect(errors).toEqual([]); expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(starts);
      await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1); await expect(page).toHaveURL(/custom=list/);
    } finally { release(); }
  });
}

for (const width of [1280, 390]) {
  test(`mission presence timeout aborts stale verification and next poll recovers without expanding the team at ${width}px`, async ({ page }) => {
    test.setTimeout(90_000); await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: "reduce" });
    await page.clock.install(); await installGpsFixture(page); await interceptServices(page, true, { mission: true });
    // Observe only the browser fetch signal; do not replace the reader or inspect component state.
    await page.addInitScript(() => {
      const original = window.fetch;
      const audit = { aborts: 0 };
      Object.defineProperty(window, "__missionPresenceAudit", { value: audit, configurable: true });
      window.fetch = (input, init) => {
        if (String(input).endsWith("/presence")) init?.signal?.addEventListener("abort", () => { audit.aborts++; }, { once: true });
        return original(input, init);
      };
    });
    const aborts = () => page.evaluate(() => window.__missionPresenceAudit.aborts);
    let reads = 0, release!: () => void; const held = new Promise<void>(resolve => { release = resolve; });
    await page.route(`**/missions/${missionId}/presence`, async route => {
      const number = ++reads; if (number === 2) await held;
      await route.fulfill({ json: { missionId, requester: { online: number !== 2, lastSeenAt: new Date(Date.now()).toISOString(), username: "requester" },
        rescuer: { online: number !== 2, lastSeenAt: new Date(Date.now()).toISOString(), username: "rescuer" } } });
    });
    const writes: string[] = [], errors: string[] = [];
    page.on("request", request => { if (request.url().includes("/api/_user/") && request.method() !== "GET") writes.push(request.url()); });
    page.on("pageerror", error => errors.push(error.message));
    await seedWorkspaceBack(page, "/_user/map_v2?tab=missions&custom=presence");
    const trigger = page.locator("#mission-tool-team"); await trigger.click();
    const team = page.getByRole("region", { name: "اعضای مأموریت", exact: true });
    const profiles = team.locator(".live-panel__member-copy strong");
    await expect(profiles).toHaveText(["درخواست‌کننده", "امدادگر", "مدیر مرکز"]);
    await expect(team.getByText("موقعیت در دسترس نیست", { exact: false })).toHaveCount(3);
    const starts = await page.evaluate(() => window.__mapV2Gps.starts());
    try {
      await expect.poll(() => reads).toBe(1); await page.clock.fastForward(30_000); await expect.poll(() => reads).toBe(2);
      await page.clock.fastForward(11_000); expect(await aborts()).toBe(0);
      await page.clock.fastForward(1_100); await expect.poll(aborts).toBe(1); expect(reads).toBe(2);
      await expect(profiles).toHaveText(["درخواست‌کننده", "امدادگر", "مدیر مرکز"]);
      await expect(team.getByText(/وضعیت اتصال نامشخص|قطع اتصال/)).toHaveCount(0);
      await expectAccessible(page, "compact mission team during presence timeout");
      await page.clock.fastForward(18_000); await expect.poll(() => reads).toBe(3);
      release(); await page.clock.fastForward(1_000); expect(reads).toBe(3); expect(await aborts()).toBe(1);
      await expect(profiles).toHaveText(["درخواست‌کننده", "امدادگر", "مدیر مرکز"]);
      await expectAccessible(page, "compact mission team after presence recovery");
      await backAndSettle(page); await expect(team).toBeHidden(); await expect(trigger).toBeFocused();
      expect(writes).toEqual([]); expect(errors).toEqual([]); expect(await page.evaluate(() => window.__mapV2Gps.starts())).toBe(starts);
      await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1); await expect(page).toHaveURL(/custom=presence/);
    } finally { release(); }
  });
}
