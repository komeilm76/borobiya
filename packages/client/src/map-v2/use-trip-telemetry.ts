import { computed, onScopeDispose, ref, watch, type Ref } from "vue";
import type { useTripWorkspace } from "./use-trip-workspace";
import { currentSpeedKmh, estimateRemainingRouteSeconds, formatRemainingTimeCompact, navigationStatusAnnouncement } from "@/sos/navigation-telemetry";

type Trip = ReturnType<typeof useTripWorkspace>;
// Consume reactive values, not concrete ComputedRef implementation details.
type ReactiveValues<T> = { [K in keyof T]: Readonly<Ref<T[K] extends Ref<infer Value> ? Value : never>> };
export interface TripTelemetrySource {
  own: Pick<Trip["own"], "position" | "lastFixAt" | "error">;
  journey: ReactiveValues<Pick<Trip["journey"], "navigating" | "selectedRoute" | "navigationPending" | "replanning" |
    "rerouteWaitingForFix" | "routePoints" | "profile" | "loading" | "remaining">> & { gpsWarning: Readonly<Ref<string | null>> };
}

/** Age a speed observation even while a device stops delivering fixes. Never synthesize speed from route estimates. */
export function useTripTelemetry(trip: TripTelemetrySource) {
  const now = ref(Date.now());
  let clock: ReturnType<typeof setInterval> | null = null;
  const journey = trip.journey;
  watch(journey.navigating, active => {
    if (clock) clearInterval(clock);
    now.value = Date.now();
    clock = active ? setInterval(() => { now.value = Date.now(); }, 1000) : null;
  }, { immediate: true });
  watch(trip.own.lastFixAt, () => { now.value = Date.now(); }, { flush: "sync" });
  const speed = computed(() => currentSpeedKmh(trip.own.position.value, trip.own.lastFixAt.value, now.value));
  const gpsMessage = computed(() => trip.own.error.value || journey.gpsWarning.value);
  const remainingTime = computed(() => {
    const fix = trip.own.position.value, route = journey.selectedRoute.value;
    if (!fix || !route || journey.navigationPending.value || journey.replanning.value || journey.rerouteWaitingForFix.value || journey.gpsWarning.value) return "—";
    const seconds = estimateRemainingRouteSeconds(fix, journey.routePoints.value, route.duration_s, journey.profile.value);
    return seconds === null ? "—" : `≈ ${formatRemainingTimeCompact(seconds)}`;
  });
  const announcement = computed(() => navigationStatusAnnouncement({ navigationPending: journey.navigationPending.value,
    calculating: journey.loading.value, replanning: journey.replanning.value, waitingForFix: journey.rerouteWaitingForFix.value,
    remainingMetres: journey.remaining.value, hasPosition: !!trip.own.position.value }));
  onScopeDispose(() => { if (clock) clearInterval(clock); });
  return { speed, remainingTime, announcement, gpsMessage };
}
