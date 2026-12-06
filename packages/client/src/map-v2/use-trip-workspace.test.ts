import { computed, effectScope, nextTick, reactive, ref, shallowRef } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Map as MapLibreMap } from "maplibre-gl";
import { mapTripSession } from "@/map/trip-session";
import { useTripWorkspace } from "./use-trip-workspace";
import type { useWorkspace } from "./use-workspace";
vi.mock("@/api/mission-routing", () => ({ getMissionRouteChoices: vi.fn(async () => [
  { polyline: "_p~iF~ps|U_ulLnnqC_mqNvxq`@", distance_m: 4000, duration_s: 600 }
]) }));
function setup() {
  const page = Object.assign(new EventTarget(), { querySelector: () => null, visibilityState: "visible" });
  const browser = new EventTarget();
  vi.stubGlobal("document", page); vi.stubGlobal("window", browser);
  const scope = effectScope(); const owner = ref<string | null>("owner");
  const missionActive = ref(false), verified = reactive({ verified: true });
  const workspace = { mode: ref("trips"), missionActive, assignment: verified,
    canPlan: computed(() => verified.verified && !missionActive.value && !mapTripSession.navigating.value),
    state: ref({ role: "user" }) } as unknown as ReturnType<typeof useWorkspace>;
  const map = shallowRef({ isStyleLoaded: () => false, getMaxBounds: () => null,
    getMaxPitch: () => 60, getMinZoom: () => 8, getMaxZoom: () => 18,
    isMoving: () => false, getCenter: () => ({ lat: 35.7, lng: 51.4 }),
    getContainer: () => ({ getBoundingClientRect: () => ({ left: 0, right: 1000, width: 1000, top: 0, bottom: 800, height: 800 }) }),
    fitBounds: vi.fn(), easeTo: vi.fn()
  } as unknown as MapLibreMap);
  const trip = scope.run(() => useTripWorkspace({ owner, token: ref("fixture"), map, workspace, dark: ref(false) }))!;
  return { scope, owner, missionActive, verified, trip, page, browser, map };
}
afterEach(() => { vi.unstubAllGlobals(); });
describe("V2 trip orchestration executes safety boundaries", () => {
  it("selects origin before destination, then fences a pending-GPS trip before mission acceptance", async () => {
    const { scope, trip } = setup();
    try {
      expect(trip.select({ lat: 35.7, lon: 51.4 })).toBe(true);
      expect(trip.step.value).toBe("destination");
      expect(trip.journey.point.value).toBeNull();
      expect(trip.select({ lat: 35.75, lon: 51.45 })).toBe(true);
      expect(trip.journey.manualOrigin.value).toEqual({ lat: 35.7, lon: 51.4 });
      await nextTick();
      trip.start();
      expect(mapTripSession.navigating.value).toBe(true);
      expect(trip.journey.navigationPending.value).toBe(true);
      expect(mapTripSession.endForMission()).toBe(true);
      expect(mapTripSession.navigating.value).toBe(false);
      expect(trip.journey.point.value).toBeNull();
      expect(trip.own.active.value).toBe(false);
    } finally { scope.stop(); }
  });
  it("retries only a stopped GPS watch for the current journey and rejects idle/disposed consent", async () => {
    const { scope, trip, owner } = setup();
    const start = vi.spyOn(trip.own, "start").mockReturnValue(true);
    try {
      trip.retryGps(); expect(start).not.toHaveBeenCalled();
      trip.select({ lat: 35.7, lon: 51.4 }); trip.select({ lat: 35.75, lon: 51.45 }); await nextTick();
      trip.start(); start.mockClear();
      const destination = trip.journey.point.value, route = trip.journey.selectedRoute.value;
      trip.retryGps(); expect(start).toHaveBeenCalledOnce();
      expect(trip.journey.point.value).toBe(destination); expect(trip.journey.selectedRoute.value).toBe(route);
      trip.own.active.value = true; trip.retryGps(); expect(start).toHaveBeenCalledOnce();
      trip.own.active.value = false; owner.value = null; trip.retryGps(); expect(start).toHaveBeenCalledOnce();
    } finally { scope.stop(); }
    trip.journey.navigating.value = true; trip.retryGps(); expect(start).toHaveBeenCalledOnce();
    trip.journey.navigating.value = false;
  });
  for (const event of ["visibilitychange", "pagehide"]) {
    it(`suspends GPS/guidance on ${event}, retaining a safe plan and requiring explicit restart`, async () => {
      const s = setup();
      let emit!: PositionCallback;
      const clear = vi.fn(), subscribe = vi.fn((success: PositionCallback) => { emit = success; return 7; });
      vi.stubGlobal("navigator", { geolocation: { watchPosition: subscribe, clearWatch: clear } });
      try {
        s.trip.select({ lat: 38.5, lon: -120.2 }); s.trip.select({ lat: 40, lon: -120 });
        for (let n = 0; n < 4; n++) await nextTick();
        s.trip.start();
        emit({ coords: { latitude: 38.5, longitude: -120.2, accuracy: 10 }, timestamp: Date.now() } as GeolocationPosition);
        for (let n = 0; n < 4; n++) await nextTick();
        expect(s.trip.journey.navigating.value).toBe(true); expect(s.trip.journey.navigationPending.value).toBe(false);
        const route = s.trip.journey.selectedRoute.value, destination = s.trip.journey.point.value;
        if (event === "visibilitychange") { s.page.visibilityState = "hidden"; s.page.dispatchEvent(new Event(event)); }
        else s.browser.dispatchEvent(new Event(event));
        expect(s.trip.own.active.value).toBe(false); expect(s.trip.own.position.value).toBeNull();
        expect(s.trip.journey.navigating.value).toBe(false); expect(mapTripSession.navigating.value).toBe(false);
        expect(s.trip.journey.selectedRoute.value).toBe(route); expect(s.trip.journey.point.value).toBe(destination);
        expect(s.trip.journey.sheetOpen.value).toBe(true); expect(clear).toHaveBeenCalledOnce();
        expect(s.trip.own.error.value).toContain("پس‌زمینه");
        emit({ coords: { latitude: 39, longitude: -120, accuracy: 10 }, timestamp: Date.now() } as GeolocationPosition);
        expect(s.trip.own.position.value).toBeNull();
        s.page.visibilityState = "hidden"; // Reject queued calls even without another event.
        s.trip.start(); s.trip.locate(); s.trip.useGpsOrigin(); s.trip.retryGps(); s.trip.resume();
        expect(subscribe).toHaveBeenCalledOnce(); expect(s.trip.journey.navigating.value).toBe(false);
        s.page.visibilityState = "visible"; s.page.dispatchEvent(new Event("visibilitychange")); s.browser.dispatchEvent(new Event("pageshow"));
        await nextTick(); expect(subscribe).toHaveBeenCalledOnce(); expect(s.trip.journey.navigating.value).toBe(false);
        s.trip.start(); expect(subscribe).toHaveBeenCalledTimes(2); expect(s.trip.journey.navigating.value).toBe(true);
      } finally { s.scope.stop(); }
    });
  }
  for (const event of ["visibilitychange", "pagehide"]) it(`fences ${event} during native subscription setup`, async () => {
    const s = setup(), clear = vi.fn();
    const subscribe = vi.fn(() => {
      if (event === "visibilitychange") { s.page.visibilityState = "hidden"; s.page.dispatchEvent(new Event(event)); }
      else s.browser.dispatchEvent(new Event(event));
      return 7;
    });
    vi.stubGlobal("navigator", { geolocation: { watchPosition: subscribe, clearWatch: clear } });
    try {
      s.trip.select({ lat: 38.5, lon: -120.2 }); s.trip.select({ lat: 40, lon: -120 }); await nextTick();
      s.trip.start(); expect(s.trip.own.active.value).toBe(false); expect(s.trip.journey.navigating.value).toBe(false);
      expect(clear).toHaveBeenCalledOnce(); expect(mapTripSession.navigating.value).toBe(false);
      expect(s.trip.journey.point.value).toEqual({ lat: 40, lon: -120 });
    } finally { s.scope.stop(); }
  });
  it("withdraws an unsafe pending route on suspension but retains its destination", async () => {
    const s = setup(), clear = vi.fn();
    vi.stubGlobal("navigator", { geolocation: { watchPosition: vi.fn(() => 7), clearWatch: clear } });
    try {
      s.trip.select({ lat: 38.5, lon: -120.2 }); s.trip.select({ lat: 40, lon: -120 }); await nextTick();
      s.trip.start(); expect(s.trip.journey.navigationPending.value).toBe(true);
      s.browser.dispatchEvent(new Event("pagehide"));
      expect(s.trip.journey.navigationPending.value).toBe(false); expect(s.trip.journey.navigating.value).toBe(false);
      expect(s.trip.journey.selectedRoute.value).toBeNull(); expect(s.trip.journey.point.value).toEqual({ lat: 40, lon: -120 });
      expect(mapTripSession.navigating.value).toBe(false); expect(clear).toHaveBeenCalledOnce();
    } finally { s.scope.stop(); }
  });
  it("rejects unverified selections and clears draft/private state on remote assignment", () => {
    const { scope, trip, verified, missionActive } = setup();
    try {
      verified.verified = false;
      expect(trip.select({ lat: 35.7, lon: 51.4 })).toBe(false);
      verified.verified = true; trip.select({ lat: 35.7, lon: 51.4 });
      missionActive.value = true;
      expect(trip.origin.value).toBeNull(); expect(trip.step.value).toBe("origin");
      expect(trip.select({ lat: 35.7, lon: 51.4 })).toBe(false);
    } finally { scope.stop(); }
  });
  it("revokes private draft/search state on account changes and unregisters its trip bridge", () => {
    const { scope, trip, owner } = setup();
    trip.select({ lat: 35.7, lon: 51.4 }); trip.searchOpen.value = true;
    owner.value = "another";
    expect(trip.origin.value).toBeNull(); expect(trip.searchOpen.value).toBe(false);
    scope.stop(); expect(mapTripSession.navigating.value).toBe(false);
    expect(mapTripSession.endForMission()).toBe(true);
  });
});
