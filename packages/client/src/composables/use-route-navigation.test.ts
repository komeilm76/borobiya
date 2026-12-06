import { effectScope, ref, nextTick } from "vue";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { useRouteNavigation, type NavigationObservation, type NavigationRuntime } from "./use-route-navigation";

const route = { distance_m: 1420, duration_s: 420, polyline: "_p~iF~ps|U_ulLnnqC" };
const mission = "50000000-0000-4000-8000-000000000005";

describe("foreground mission navigation (T3.5.6)", () => {
  it("wires the active mission map to north-up reset on navigation exit", () => {
    const view = readFileSync(new URL("../views/_user/UserMissionView.vue", import.meta.url), "utf8");
    expect(view).toContain('routeMap?.easeTo({ pitch: 0, bearing: 0, duration: 450 })');
    expect(view).toContain('@click="stopGuidance"');
    expect(view).toContain('navigation.dismissError();');
    expect(view).toContain('navigation.stop();'); // also closes on mission/account/unmount
  });

  it("starts only with an owned selected route, follows at most once per second, and clears watch on stop", () => {
    let onFix!: (fix: NavigationObservation) => void;
    let now = 1000;
    const clear = vi.fn();
    const subscribe = vi.fn((fix: typeof onFix) => { onFix = fix; return clear; });
    const runtime: NavigationRuntime = { subscribe, now: () => now };
    const camera = vi.fn();
    const selected = ref<typeof route | null>(route);
    const nav = useRouteNavigation(ref("rescuer"), ref(mission), selected, ref("car"), camera, runtime);
    expect(nav.start()).toBe(true);
    expect(nav.start()).toBe(false);
    onFix({ lat: 38.5, lon: -120.2, accuracy: 10, timestamp: Date.now() });
    onFix({ lat: 38.51, lon: -120.19, accuracy: 10, timestamp: Date.now() });
    expect(camera).toHaveBeenCalledTimes(1);
    expect(camera.mock.calls[0]?.[0]).toMatchObject({ pitch: 60, zoom: 17, center: [-120.2, 38.5] });
    now += 1001;
    onFix({ lat: 38.51, lon: -120.19, accuracy: 10, timestamp: Date.now() });
    expect(camera).toHaveBeenCalledTimes(2);
    onFix({ lat: 200, lon: 2, accuracy: 10, timestamp: Date.now() });
    expect(camera).toHaveBeenCalledTimes(2);
    nav.stop();
    expect(clear).toHaveBeenCalledOnce();
    onFix({ lat: 38.52, lon: -120.18, accuracy: 10, timestamp: Date.now() });
    expect(camera).toHaveBeenCalledTimes(2);
    expect(nav.fix.value).toBeNull();
    selected.value = null;
    expect(nav.start()).toBe(false);
  });

  it("recenters on a fresh fix without opening a second GPS watch, but never uses an expired or stopped fix", () => {
    vi.useFakeTimers();
    vi.setSystemTime(100_000);
    let emit!: (point: NavigationObservation) => void;
    const subscribe = vi.fn((onFix: typeof emit) => { emit = onFix; return vi.fn(); });
    const follow = vi.fn();
    const scope = effectScope();
    try {
      const nav = scope.run(() => useRouteNavigation(ref("rescuer"), ref(mission), ref(route), ref("car"), follow,
        { subscribe, now: () => Date.now() }))!;
      expect(nav.recenter()).toBe(false);
      nav.start();
      expect(nav.recenter()).toBe(false); // An active watch is not a live fix yet.
      emit({ lat: 38.5, lon: -120.2, accuracy: 10, timestamp: Date.now() });
      expect(follow).toHaveBeenCalledTimes(1);
      nav.recenter(); // Explicit action bypasses the automatic one-second throttle.
      expect(follow).toHaveBeenCalledTimes(2);
      expect(follow.mock.calls[1]?.[0]).toMatchObject({ center: [-120.2, 38.5], pitch: 60 });
      expect(subscribe).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(20_000);
      expect(nav.recenter()).toBe(false); // No stale position can move the camera.
      expect(follow).toHaveBeenCalledTimes(2);
      emit({ lat: 38.6, lon: -120.3, accuracy: 10, timestamp: Date.now() });
      expect(nav.recenter()).toBe(true);
      expect(follow.mock.calls.at(-1)?.[0]).toMatchObject({ center: [-120.3, 38.6] });
      nav.stop();
      expect(nav.recenter()).toBe(false);
      expect(subscribe).toHaveBeenCalledTimes(1);
    } finally { scope.stop(); vi.useRealTimers(); }
  });

  it("drops an old mission fix on a transient GPS error and follows the next valid fix immediately", () => {
    let emit!: (point: NavigationObservation) => void;
    let fail!: (denied: boolean) => void;
    let now = 1_000;
    const clear = vi.fn();
    const follow = vi.fn();
    const scope = effectScope();
    try {
      const nav = scope.run(() => useRouteNavigation(ref("rescuer"), ref(mission), ref(route), ref("car"), follow, {
        subscribe: (onFix, onError) => { emit = onFix; fail = onError; return clear; }, now: () => now
      }))!;
      expect(nav.start()).toBe(true);
      emit({ lat: 38.5, lon: -120.2, accuracy: 10, timestamp: Date.now() });
      expect(nav.fix.value?.lat).toBe(38.5);
      fail(false);
      expect(nav.active.value).toBe(true); // GPS watch stays alive for recovery.
      expect(nav.fix.value).toBeNull(); // A stale fix must not claim that camera is following live GPS.
      expect(nav.error.value).toContain("GPS");
      now += 100; // Do not wait out the camera throttle to resume after an outage.
      emit({ lat: 38.6, lon: -120.3, accuracy: 10, timestamp: Date.now() });
      expect(nav.fix.value?.lat).toBe(38.6);
      expect(nav.error.value).toBeNull();
      expect(follow).toHaveBeenCalledTimes(2);
    } finally { scope.stop(); }
    expect(clear).toHaveBeenCalledOnce();
  });

  it("expires a silent mission GPS fix, keeps watching for recovery and clears its deadline on stop", () => {
    vi.useFakeTimers();
    vi.setSystemTime(100_000);
    let emit!: (point: NavigationObservation) => void;
    const clear = vi.fn();
    const follow = vi.fn();
    const scope = effectScope();
    try {
      const nav = scope.run(() => useRouteNavigation(ref("rescuer"), ref(mission), ref(route), ref("car"), follow, {
        subscribe: (onFix) => { emit = onFix; return clear; }, now: () => Date.now()
      }))!;
      nav.start();
      emit({ lat: 38.5, lon: -120.2, accuracy: 10, timestamp: Date.now() });
      vi.advanceTimersByTime(19_999);
      expect(nav.fix.value?.lat).toBe(38.5);
      vi.advanceTimersByTime(1);
      expect(nav.fix.value).toBeNull();
      expect(nav.error.value).toContain("GPS");
      expect(nav.active.value).toBe(true);
      expect(clear).not.toHaveBeenCalled();
      emit({ lat: 38.6, lon: -120.3, accuracy: 10, timestamp: Date.now() });
      expect(nav.fix.value?.lat).toBe(38.6);
      expect(nav.error.value).toBeNull();
      expect(follow).toHaveBeenCalledTimes(2);
      nav.stop();
      vi.advanceTimersByTime(21_000);
      expect(nav.error.value).toBeNull();
      expect(nav.fix.value).toBeNull();
      expect(clear).toHaveBeenCalledOnce();
    } finally { scope.stop(); vi.useRealTimers(); }
  });

  it("renews freshness only on valid GPS observations and revokes it on a mission switch", () => {
    vi.useFakeTimers();
    vi.setSystemTime(200_000);
    const missionId = ref<string | null>(mission);
    let emit!: (point: NavigationObservation) => void;
    const scope = effectScope();
    try {
      const nav = scope.run(() => useRouteNavigation(ref("rescuer"), missionId, ref(route), ref("foot"), vi.fn(), {
        subscribe: (onFix) => { emit = onFix; return () => {}; }, now: () => Date.now()
      }))!;
      nav.start();
      emit({ lat: 38.5, lon: -120.2, accuracy: 10, timestamp: Date.now() });
      vi.advanceTimersByTime(15_000);
      emit({ lat: 200, lon: 2, accuracy: 10, timestamp: Date.now() }); // Invalid samples must not extend freshness.
      vi.advanceTimersByTime(3_000);
      emit({ lat: 38.6, lon: -120.3, accuracy: 10, timestamp: Date.now() });
      vi.advanceTimersByTime(2_000);
      expect(nav.fix.value?.lat).toBe(38.6); // First observation's timer was replaced.
      missionId.value = null;
      vi.advanceTimersByTime(25_000);
      expect(nav.active.value).toBe(false);
      expect(nav.fix.value).toBeNull();
      expect(nav.error.value).toBeNull(); // No stale deadline from the old mission.
    } finally { scope.stop(); vi.useRealTimers(); }
  });

  it("stops on mission/owner/route/profile changes and on permission denial", async () => {
    let fix!: (point: NavigationObservation) => void;
    let fail!: (denied: boolean) => void;
    const clear = vi.fn();
    const runtime: NavigationRuntime = {
      subscribe: (onFix, onError) => { fix = onFix; fail = onError; return clear; }, now: () => 1000
    };
    const owner = ref<string | null>("rescuer");
    const missionId = ref<string | null>(mission);
    const selected = ref<typeof route | null>(route);
    const profile = ref<"car" | "foot" | "bicycle">("car");
    const camera = vi.fn();
    const nav = useRouteNavigation(owner, missionId, selected, profile, camera, runtime);
    expect(nav.start()).toBe(true);
    profile.value = "foot";
    fix({ lat: 38.5, lon: -120.2, accuracy: 10, timestamp: Date.now() }); // event arriving before Vue's watcher flush is guarded too
    await nextTick();
    expect(nav.active.value).toBe(false);
    expect(camera).not.toHaveBeenCalled();
    expect(nav.start()).toBe(true);
    fail(true);
    expect(nav.error.value).toContain("متوقف");
    expect(nav.active.value).toBe(false);
    expect(nav.start()).toBe(true);
    missionId.value = null;
    await nextTick();
    expect(nav.active.value).toBe(false);
    expect(clear).toHaveBeenCalledTimes(3);
  });

  it("revokes GPS consent immediately across a same-tick logout and login", async () => {
    const owner = ref<string | null>("rescuer");
    const clear = vi.fn();
    let onFix!: (fix: NavigationObservation) => void;
    const camera = vi.fn();
    const nav = useRouteNavigation(owner, ref(mission), ref(route), ref("car"), camera, {
      subscribe: (fix) => { onFix = fix; return clear; }, now: () => 1000
    });
    expect(nav.start()).toBe(true);
    owner.value = null;
    expect(nav.active.value).toBe(false);
    expect(nav.fix.value).toBeNull();
    expect(clear).toHaveBeenCalledOnce();
    owner.value = "rescuer"; // a fresh login cannot inherit the earlier watch/consent
    await nextTick();
    onFix({ lat: 38.5, lon: -120.2, accuracy: 10, timestamp: Date.now() });
    expect(nav.active.value).toBe(false);
    expect(camera).not.toHaveBeenCalled();
    expect(nav.start()).toBe(true); // the user must explicitly start again
    nav.stop();
    expect(clear).toHaveBeenCalledTimes(2);
  });

  it("ignores queued callbacks from a stopped watch after a fresh navigation start", () => {
    const fixes: Array<(fix: NavigationObservation) => void> = [];
    const failures: Array<(denied: boolean) => void> = [];
    const clear = vi.fn();
    const camera = vi.fn();
    const nav = useRouteNavigation(ref("rescuer"), ref(mission), ref(route), ref("car"), camera, {
      subscribe: (onFix, onError) => { fixes.push(onFix); failures.push(onError); return clear; }, now: () => 1000
    });
    expect(nav.start()).toBe(true);
    nav.stop();
    expect(nav.start()).toBe(true);
    fixes[0]?.({ lat: 38.5, lon: -120.2, accuracy: 10, timestamp: Date.now() });
    failures[0]?.(true);
    expect(nav.active.value).toBe(true);
    expect(nav.error.value).toBeNull();
    fixes[1]?.({ lat: 38.51, lon: -120.19, accuracy: 10, timestamp: Date.now() });
    expect(camera).toHaveBeenCalledOnce();
    nav.stop();
    expect(clear).toHaveBeenCalledTimes(2);
  });

  it("returns to a level north-up camera once on exit, denial, and mission change", async () => {
    let deny!: (denied: boolean) => void;
    const clear = vi.fn();
    const reset = vi.fn();
    const owner = ref<string | null>("rescuer");
    const missionId = ref<string | null>(mission);
    const nav = useRouteNavigation(owner, missionId, ref(route), ref("car"), vi.fn(), {
      subscribe: (_fix, onError) => { deny = onError; return clear; }, now: () => 1000
    }, reset);
    nav.stop(); // never started: no camera movement
    expect(reset).not.toHaveBeenCalled();
    expect(nav.start()).toBe(true);
    expect(reset).not.toHaveBeenCalled();
    nav.stop();
    expect(reset).toHaveBeenCalledTimes(1);
    nav.stop(); // repeated stop is idempotent
    expect(reset).toHaveBeenCalledTimes(1);
    expect(nav.start()).toBe(true);
    deny(true);
    expect(reset).toHaveBeenCalledTimes(2);
    expect(nav.start()).toBe(true);
    missionId.value = null;
    await nextTick();
    expect(reset).toHaveBeenCalledTimes(3);
    expect(clear).toHaveBeenCalledTimes(3);
  });

  it("does not let a disposed map's camera error mask GPS cleanup", () => {
    const clear = vi.fn();
    const nav = useRouteNavigation(ref("rescuer"), ref(mission), ref(route), ref("car"), vi.fn(), {
      subscribe: () => clear, now: () => 1000
    }, () => { throw new Error("map removed"); });
    expect(nav.start()).toBe(true);
    expect(() => nav.stop()).not.toThrow();
    expect(clear).toHaveBeenCalledOnce();
    expect(nav.active.value).toBe(false);
    expect(nav.fix.value).toBeNull();
  });

  it("clears the private fix and restores the camera even when a native GPS disposer throws", () => {
    const clear = vi.fn(() => { throw new Error("clearWatch bridge failed"); });
    const reset = vi.fn();
    let onFix!: (point: NavigationObservation) => void;
    const camera = vi.fn();
    const nav = useRouteNavigation(ref("rescuer"), ref(mission), ref(route), ref("car"), camera, {
      subscribe: (fix) => { onFix = fix; return clear; }, now: () => 1000
    }, reset);
    expect(nav.start()).toBe(true);
    onFix({ lat: 38.5, lon: -120.2, accuracy: 10, timestamp: Date.now() });
    expect(nav.fix.value).not.toBeNull();
    expect(() => nav.stop()).not.toThrow();
    expect(clear).toHaveBeenCalledOnce();
    expect(nav.active.value).toBe(false);
    expect(nav.fix.value).toBeNull();
    expect(reset).toHaveBeenCalledOnce();
    onFix({ lat: 38.6, lon: -120.3, accuracy: 10, timestamp: Date.now() });
    expect(camera).toHaveBeenCalledOnce();
  });

  it("revokes foreground GPS on tab hiding or page exit and never restarts without consent", () => {
    const page = new EventTarget() as Document;
    const browser = new EventTarget() as Window;
    let hidden = false;
    Object.defineProperty(page, "visibilityState", { get: () => hidden ? "hidden" : "visible" });
    vi.stubGlobal("document", page);
    vi.stubGlobal("window", browser);
    const clear = vi.fn();
    const subscribe = vi.fn(() => clear);
    const reset = vi.fn();
    const scope = effectScope();
    try {
      const nav = scope.run(() => useRouteNavigation(ref("rescuer"), ref(mission), ref(route), ref("car"), vi.fn(),
        { subscribe, now: Date.now }, reset))!;
      expect(nav.start()).toBe(true);
      expect(nav.active.value).toBe(true);
      hidden = true;
      page.dispatchEvent(new Event("visibilitychange"));
      expect(clear).toHaveBeenCalledOnce();
      expect(reset).toHaveBeenCalledOnce();
      expect(nav.active.value).toBe(false);
      expect(nav.fix.value).toBeNull();
      expect(nav.error.value).toContain("پس‌زمینه");
      expect(nav.start()).toBe(false);
      expect(subscribe).toHaveBeenCalledOnce();
      hidden = false;
      page.dispatchEvent(new Event("visibilitychange"));
      expect(nav.active.value).toBe(false);
      expect(nav.start()).toBe(true);
      browser.dispatchEvent(new Event("pagehide"));
      expect(clear).toHaveBeenCalledTimes(2);
      expect(reset).toHaveBeenCalledTimes(2);
      expect(nav.active.value).toBe(false);
      nav.dismissError();
      expect(nav.error.value).toBeNull();
    } finally { scope.stop(); vi.unstubAllGlobals(); }
  });

  it("closes a GPS subscription if the page hides during setup", () => {
    const page = new EventTarget() as Document;
    let hidden = false;
    Object.defineProperty(page, "visibilityState", { get: () => hidden ? "hidden" : "visible" });
    vi.stubGlobal("document", page);
    const clear = vi.fn();
    const scope = effectScope();
    try {
      const nav = scope.run(() => useRouteNavigation(ref("rescuer"), ref(mission), ref(route), ref("car"), vi.fn(), {
        subscribe: () => { hidden = true; page.dispatchEvent(new Event("visibilitychange")); return clear; },
        now: Date.now
      }))!;
      expect(nav.start()).toBe(false);
      expect(nav.active.value).toBe(false);
      expect(clear).toHaveBeenCalledOnce();
      expect(nav.error.value).toContain("پس‌زمینه");
    } finally { scope.stop(); vi.unstubAllGlobals(); }
  });

  it("stops the GPS watch when the composable scope is disposed", () => {
    const clear = vi.fn();
    const scope = effectScope();
    const nav = scope.run(() => useRouteNavigation(ref("rescuer"), ref(mission), ref(route), ref("car"), vi.fn(), {
      subscribe: () => clear, now: () => 1000
    }))!;
    expect(nav.start()).toBe(true);
    scope.stop();
    expect(clear).toHaveBeenCalledOnce();
    expect(nav.active.value).toBe(false);
  });

  it("clears the GPS watch when subscription reports denial synchronously", () => {
    const clear = vi.fn();
    const nav = useRouteNavigation(ref("rescuer"), ref(mission), ref(route), ref("car"), vi.fn(), {
      subscribe: (_onFix, onError) => { onError(true); return clear; }, now: () => 1000
    });
    expect(nav.start()).toBe(false);
    expect(nav.active.value).toBe(false);
    expect(clear).toHaveBeenCalledOnce();
  });

  it("requires accurate, timestamped observations and recovers without a second watch", () => {
    vi.useFakeTimers(); vi.setSystemTime(100_000);
    let emit!: (fix: NavigationObservation) => void;
    const follow = vi.fn(), subscribe = vi.fn((fix: typeof emit) => { emit = fix; return vi.fn(); });
    const scope = effectScope();
    try {
      const nav = scope.run(() => useRouteNavigation(ref("rescuer"), ref(mission), ref(route), ref("car"), follow, { subscribe, now: Date.now }))!;
      nav.start();
      const sample = (accuracy: number | null, timestamp = Date.now()) => ({ lat: 38.5, lon: -120.2, accuracy, timestamp });
      for (const accuracy of [null, NaN, Infinity, -1, 81, 500]) {
        emit(sample(accuracy)); expect(nav.fix.value).toBeNull(); expect(nav.error.value).toContain("دقیق");
        expect(nav.recenter()).toBe(false);
      }
      const missingAccuracy = sample(10); Reflect.deleteProperty(missingAccuracy, "accuracy"); emit(missingAccuracy);
      const missingTimestamp = sample(10); Reflect.deleteProperty(missingTimestamp, "timestamp"); emit(missingTimestamp);
      expect(nav.fix.value).toBeNull(); expect(follow).not.toHaveBeenCalled();
      emit(sample(80)); expect(nav.fix.value).toEqual({ lat: 38.5, lon: -120.2 }); expect(nav.error.value).toBeNull();
      vi.advanceTimersByTime(1); emit(sample(200)); expect(nav.fix.value).toBeNull();
      emit(sample(10)); expect(nav.fix.value).not.toBeNull(); expect(follow).toHaveBeenCalledTimes(2);
      expect(subscribe).toHaveBeenCalledOnce(); expect(nav.active.value).toBe(true);
    } finally { scope.stop(); vi.useRealTimers(); }
  });

  it("rejects expired/future/replayed observations without renewing or clearing a newer fix", () => {
    vi.useFakeTimers(); vi.setSystemTime(100_000);
    let emit!: (fix: NavigationObservation) => void;
    const follow = vi.fn(), scope = effectScope();
    try {
      const nav = scope.run(() => useRouteNavigation(ref("rescuer"), ref(mission), ref(route), ref("car"), follow, {
        subscribe: fix => { emit = fix; return vi.fn(); }, now: Date.now
      }))!;
      nav.start();
      const sample = (timestamp: number, accuracy = 10) => ({ lat: 38.5, lon: -120.2, accuracy, timestamp });
      for (const time of [NaN, Infinity, 80_000, 79_999, 101_001]) emit(sample(time));
      expect(nav.fix.value).toBeNull(); expect(follow).not.toHaveBeenCalled();
      emit(sample(95_000)); expect(nav.fix.value).not.toBeNull(); // Cached but within the observation window.
      vi.advanceTimersByTime(10_000);
      emit(sample(94_999, 400)); // Old coarse replay cannot withdraw newer evidence.
      emit(sample(95_000)); // Same observation cannot acquire a fresh 20-second lease.
      expect(nav.fix.value).not.toBeNull();
      vi.advanceTimersByTime(4_999); expect(nav.fix.value).not.toBeNull();
      vi.advanceTimersByTime(1); expect(nav.fix.value).toBeNull(); expect(nav.error.value).toContain("تازه");
      expect(nav.active.value).toBe(true); expect(nav.recenter()).toBe(false);
      emit(sample(Date.now())); expect(nav.fix.value).not.toBeNull(); expect(nav.error.value).toBeNull();
    } finally { scope.stop(); vi.useRealTimers(); }
  });

  it("refuses stale recenter even if the browser delayed the expiry timer", () => {
    vi.useFakeTimers(); vi.setSystemTime(100_000);
    let emit!: (fix: NavigationObservation) => void;
    const scope = effectScope(), follow = vi.fn();
    try {
      const nav = scope.run(() => useRouteNavigation(ref("rescuer"), ref(mission), ref(route), ref("car"), follow, {
        subscribe: fix => { emit = fix; return vi.fn(); }, now: Date.now
      }))!;
      nav.start(); emit({ lat: 38.5, lon: -120.2, accuracy: 10, timestamp: Date.now() });
      vi.setSystemTime(120_000); // Deliberately don't run pending timers.
      expect(nav.recenter()).toBe(false); expect(nav.fix.value).toBeNull(); expect(nav.error.value).toContain("تازه");
      expect(follow).toHaveBeenCalledOnce(); expect(vi.getTimerCount()).toBe(0); expect(nav.active.value).toBe(true);
    } finally { scope.stop(); vi.useRealTimers(); }
  });

  it("reports missing GPS support without claiming navigation started", () => {
    const nav = useRouteNavigation(ref("rescuer"), ref(mission), ref(route), ref("car"), vi.fn(), {
      subscribe: () => { throw new Error("unavailable"); }, now: () => 0
    });
    expect(nav.start()).toBe(false);
    expect(nav.active.value).toBe(false);
    expect(nav.error.value).toContain("در دسترس نیست");
  });
});
