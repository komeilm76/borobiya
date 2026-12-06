import { effectScope, nextTick, ref } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useTripTelemetry, type TripTelemetrySource } from "./use-trip-telemetry";
import type { OwnMapFix } from "@/composables/use-own-map-position";
function setup() {
  const scope = effectScope();
  const source = { own: { position: ref<OwnMapFix | null>(null), lastFixAt: ref<number | null>(null), error: ref<string | null>(null) },
    journey: { navigating: ref(false), selectedRoute: ref({ polyline: "", distance_m: 1000, duration_s: 100 }),
      navigationPending: ref(false), replanning: ref(false), rerouteWaitingForFix: ref(false), gpsWarning: ref<string | null>(null),
      routePoints: ref<[number, number][]>([[51.4, 35.7], [51.41, 35.71]]), profile: ref("car" as const), loading: ref(false), remaining: ref<number | null>(1000) } } satisfies TripTelemetrySource;
  const telemetry = scope.run(() => useTripTelemetry(source))!;
  return { scope, source, telemetry };
}
afterEach(() => vi.useRealTimers());
describe("V2 trip live telemetry", () => {
  it("resets the speed clock on each start and ages observations without more fixes", async () => {
    vi.useFakeTimers(); vi.setSystemTime(100_000); const s = setup();
    try {
      vi.setSystemTime(200_000);
      s.source.own.position.value = { lat: 35.7, lon: 51.4, accuracy: 10, speed: 10 };
      s.source.own.lastFixAt.value = Date.now(); s.source.journey.navigating.value = true; await nextTick();
      expect(s.telemetry.speed.value).toBe(36);
      await vi.advanceTimersByTimeAsync(16_000); expect(s.telemetry.speed.value).toBeNull();
      s.source.journey.navigating.value = false; await nextTick(); expect(vi.getTimerCount()).toBe(0);
      vi.setSystemTime(300_000); s.source.own.lastFixAt.value = Date.now(); s.source.journey.navigating.value = true; await nextTick();
      expect(s.telemetry.speed.value).toBe(36); expect(vi.getTimerCount()).toBe(1);
      vi.setSystemTime(300_500); s.source.own.lastFixAt.value = Date.now();
      expect(s.telemetry.speed.value).toBe(36); // The new sample need not wait for the one-second age clock.
    } finally { s.scope.stop(); }
    expect(vi.getTimerCount()).toBe(0);
  });
  it("shows the private denial/stale reason and never estimates time while GPS or routing is uncertain", () => {
    const s = setup();
    try {
      s.source.own.position.value = { lat: 35.7, lon: 51.4, accuracy: 10 };
      expect(s.telemetry.remainingTime.value).toContain("≈");
      s.source.journey.gpsWarning.value = "دقت کافی نیست";
      s.source.own.error.value = "دسترسی مکان قطع شد";
      expect(s.telemetry.gpsMessage.value).toBe("دسترسی مکان قطع شد"); expect(s.telemetry.remainingTime.value).toBe("—");
      s.source.own.error.value = null; expect(s.telemetry.gpsMessage.value).toBe("دقت کافی نیست");
      s.source.journey.gpsWarning.value = null;
      for (const pending of [s.source.journey.navigationPending, s.source.journey.replanning, s.source.journey.rerouteWaitingForFix]) {
        pending.value = true; expect(s.telemetry.remainingTime.value).toBe("—"); pending.value = false;
      }
      s.source.own.position.value = null; expect(s.telemetry.remainingTime.value).toBe("—");
      s.source.journey.remaining.value = null; expect(s.telemetry.announcement.value).toContain("در انتظار GPS");
    } finally { s.scope.stop(); }
  });
});
