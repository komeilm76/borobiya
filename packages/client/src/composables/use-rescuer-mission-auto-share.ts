import { computed, onScopeDispose, ref, watch, type Ref } from "vue";
import type { Mission } from "@shared/index";
import { listRescuerMissions } from "@/api/mission";
import { accountSessionKey } from "./device-identity";
import { isActiveMission } from "./use-mission-desk";
import { useMissionLiveLocations, type MissionLiveRuntime, type LiveMissionIdentity } from "./use-mission-live-locations";

const POLL_MS = 30_000;
/** Bound the whole verification, including session recovery and an unreadable response body. */
export const MISSION_ASSIGNMENT_DEADLINE_MS = 12_000;
export interface RescuerAutoShareRuntime {
  list?: typeof listRescuerMissions;
  live?: MissionLiveRuntime;
}

/** App-scoped: a confirmed active assignment, not the currently displayed page, owns the GPS publisher. */
export function useRescuerMissionAutoShare(
  token: Ref<string | null>, owner: Ref<string | null>, ensureSession?: () => Promise<unknown>,
  runtime: RescuerAutoShareRuntime = {}
) {
  const session = computed(() => accountSessionKey(owner.value, token.value));
  const mission = ref<LiveMissionIdentity | null>(null);
  const error = ref<string | null>(null);
  const refreshing = ref(false);
  const verified = ref(false);
  const hadActiveMission = ref(false);
  const live = useMissionLiveLocations(mission, token, owner, ensureSession, runtime.live, true);
  let generation = 0, disposed = false;
  let controller: AbortController | null = null;
  let pending: Promise<void> | null = null;

  function invalidate(): void {
    ++generation;
    controller?.abort(); controller = null; pending = null; refreshing.value = false;
  }
  async function boundedVerification<T>(read: () => Promise<T>, request: AbortController): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let onAbort = () => {};
    const deadline = new Promise<never>((_, reject) => {
      onAbort = () => reject(new Error("ASSIGNMENT_VERIFICATION_ABORTED"));
      request.signal.addEventListener("abort", onAbort, { once: true });
      timer = setTimeout(() => { request.abort(); reject(new Error("ASSIGNMENT_VERIFICATION_TIMEOUT")); }, MISSION_ASSIGNMENT_DEADLINE_MS);
    });
    try { return await Promise.race([read(), deadline]); }
    finally { if (timer !== null) clearTimeout(timer); request.signal.removeEventListener("abort", onAbort); }
  }
  function refresh(): Promise<void> {
    const key = session.value;
    const userId = owner.value;
    if (disposed || !key || !userId) return Promise.resolve();
    if (pending) return pending;
    const current = ++generation, request = new AbortController();
    const valid = () => !disposed && current === generation && session.value === key;
    // Register the pending identity before reactive setup can synchronously change the login.
    const task = Promise.resolve().then(async () => {
      if (!valid() || request.signal.aborted) return;
      try {
        const page = await boundedVerification(async () => {
          await ensureSession?.();
          if (!valid() || request.signal.aborted || !token.value) throw new Error("ASSIGNMENT_VERIFICATION_ABORTED");
          // The server orders active missions first, even if there are many completed rows.
          return (runtime.list ?? listRescuerMissions)(token.value, 1, request.signal);
        }, request);
        if (!valid()) return;
        const active = page.items.find((item: Mission) => item.rescuerId === userId && isActiveMission(item.status));
        const next = active ? { id: active.id, rescuerId: active.rescuerId, requesterId: active.requesterId } : null;
        const previous = mission.value;
        // Identical verification must not churn the room/GPS watch on every poll.
        if (!next || !previous || next.id !== previous.id || next.rescuerId !== previous.rescuerId || next.requesterId !== previous.requesterId)
          mission.value = next;
        if (!valid()) return;
        hadActiveMission.value = Boolean(active);
        verified.value = true;
        error.value = null;
      } catch {
        if (valid()) {
          // Neither a failed nor a stalled status read proves the assignment remains active.
          verified.value = false;
          mission.value = null;
          error.value = "وضعیت مأموریت تأیید نشد؛ اشتراک موقعیت متوقف شد. دوباره بررسی کنید.";
        }
      } finally {
        if (valid()) { controller = null; pending = null; refreshing.value = false; }
      }
    });
    controller = request; pending = task; refreshing.value = true;
    return task;
  }
  /** A server-confirmed acceptance must not join an older, pre-commit status read. */
  function verifyAcceptedAssignment(): Promise<void> {
    if (disposed || !session.value) return Promise.resolve();
    invalidate();
    return refresh();
  }
  function retry(): void {
    if (disposed || !session.value || pending) return;
    if (mission.value && live.connected.value && !live.recoveryPending.value) live.startSharing();
    else if (mission.value) void live.start();
    else void refresh();
  }
  watch(session, (next) => {
    invalidate();
    verified.value = false;
    mission.value = null; // Revoke old GPS/room synchronously, before any new account can render.
    hadActiveMission.value = false;
    error.value = null;
    if (next) void refresh();
  }, { immediate: true, flush: "sync" });
  watch(live.endedMissionId, (id) => {
    if (!id || mission.value?.id !== id) return;
    invalidate();
    verified.value = false;
    mission.value = null;
    void refresh(); // Verify a terminal socket/ack against the authoritative mission list.
  }, { flush: "sync" });
  const timer = setInterval(() => { if (session.value) void refresh(); }, POLL_MS);
  timer.unref?.();
  onScopeDispose(() => { disposed = true; clearInterval(timer); invalidate(); verified.value = false; mission.value = null; });
  return { mission, live, refreshing, verified, error, hadActiveMission, refresh, verifyAcceptedAssignment, retry };
}
