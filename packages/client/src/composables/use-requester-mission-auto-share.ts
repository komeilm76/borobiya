import { computed, effectScope, onScopeDispose, ref, shallowRef, watch, type EffectScope, type Ref } from "vue";
import type { Mission } from "@shared/index";
import { listRequesterMissions } from "@/api/mission";
import { accountSessionKey } from "./device-identity";
import { isActiveMission } from "./use-mission-desk";
import { browserWatch, useMissionLiveLocations, type MissionLiveRuntime, type LiveMissionIdentity } from "./use-mission-live-locations";

const POLL_MS = 30_000;
export const REQUESTER_ASSIGNMENT_DEADLINE_MS = 12_000;
export interface RequesterAutoShareRuntime {
  list?: typeof listRequesterMissions;
  live?: MissionLiveRuntime;
}
type Publisher = { scope: EffectScope; mission: Ref<LiveMissionIdentity | null>;
  live: ReturnType<typeof useMissionLiveLocations> };

/** One requester can have several accepted rescuers. Publish separately to *each*
 * verified active mission; no map page or single selected SOS owns these watches. */
export function useRequesterMissionAutoShare(
  token: Ref<string | null>, owner: Ref<string | null>, ensureSession?: () => Promise<unknown>,
  runtime: RequesterAutoShareRuntime = {}
) {
  const session = computed(() => accountSessionKey(owner.value, token.value));
  const missions = ref<LiveMissionIdentity[]>([]);
  const error = ref<string | null>(null);
  const refreshing = ref(false);
  const verified = ref(false);
  const publishers = shallowRef(new Map<string, Publisher>());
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
      onAbort = () => {
        if (timer !== null) clearTimeout(timer);
        reject(new Error("REQUESTER_ASSIGNMENT_ABORTED"));
      };
      request.signal.addEventListener("abort", onAbort, { once: true });
      timer = setTimeout(() => request.abort(), REQUESTER_ASSIGNMENT_DEADLINE_MS);
    });
    try { return await Promise.race([read(), deadline]); }
    finally { if (timer !== null) clearTimeout(timer); request.signal.removeEventListener("abort", onAbort); }
  }
  // Each accepted rescuer has a separate authorized room/socket, but the requester's
  // device needs only one native GPS watch. Multiplex fixes to active publishers.
  type Fix = { lat: number; lon: number; accuracy?: number; timestamp?: number };
  const observers = new Set<{ fix: (value: Fix) => void; error: (denied: boolean) => void }>();
  let stopNative: (() => void) | null = null;
  let nativeEpoch = 0;
  const watchPosition: NonNullable<MissionLiveRuntime["watchPosition"]> = (fix, error) => {
    const observer = { fix, error };
    observers.add(observer);
    if (!stopNative) {
      const epoch = ++nativeEpoch;
      try {
        const cleanup = (runtime.live?.watchPosition ?? browserWatch)(
          (value) => { for (const item of [...observers]) { if (epoch !== nativeEpoch) return; item.fix(value); } },
          (denied) => { for (const item of [...observers]) { if (epoch !== nativeEpoch) return; item.error(denied); } }
        );
        if (epoch === nativeEpoch && observers.size) stopNative = cleanup;
        else cleanup();
      } catch (caught) { observers.delete(observer); if (epoch === nativeEpoch) ++nativeEpoch; throw caught; }
    }
    return () => {
      observers.delete(observer);
      if (!observers.size) {
        ++nativeEpoch; // Fence callbacks before native cleanup can reenter or a new watch starts.
        const stop = stopNative;
        stopNative = null;
        try { stop?.(); } catch { /* All observers are fenced; native cleanup is best-effort. */ }
      }
    };
  };

  function stopAll(): void {
    for (const publisher of publishers.value.values()) {
      publisher.mission.value = null; // fence GPS callbacks before closing their socket scope
      publisher.scope.stop();
    }
    publishers.value = new Map();
    missions.value = [];
  }
  function reconcile(next: LiveMissionIdentity[], valid: () => boolean): void {
    const wanted = new Map(next.map((mission) => [mission.id, mission]));
    const updated = new Map(publishers.value);
    const staged: EffectScope[] = [];
    let committed = false;
    try {
      for (const [id, publisher] of updated) {
        const wantedMission = wanted.get(id), previous = publisher.mission.value;
        if (wantedMission && previous?.rescuerId === wantedMission.rescuerId && previous.requesterId === wantedMission.requesterId) continue;
        publisher.mission.value = null;
        publisher.scope.stop();
        updated.delete(id);
      }
      for (const [id, mission] of wanted) {
        if (!valid()) return;
        if (updated.has(id)) continue;
        const scope = effectScope(true);
        staged.push(scope);
        const entry = scope.run(() => {
          const identity = ref<LiveMissionIdentity | null>(mission);
          const live = useMissionLiveLocations(identity, token, owner, ensureSession,
            { ...runtime.live, watchPosition }, true);
          watch(live.endedMissionId, (ended) => {
            if (ended !== id || disposed || publishers.value.get(id)?.mission !== identity) return;
            invalidate();
            verified.value = false;
            identity.value = null;
            const remaining = new Map(publishers.value);
            remaining.delete(id); publishers.value = remaining;
            missions.value = missions.value.filter((item) => item.id !== id);
            scope.stop();
            void refresh(); // Never join a pre-terminal snapshot; siblings keep their bounded ownership.
          }, { flush: "sync" });
          return { scope, mission: identity, live };
        });
        if (entry && valid()) updated.set(id, entry);
        else scope.stop();
      }
      if (!valid()) return;
      publishers.value = updated;
      if (valid()) missions.value = next;
      committed = valid();
    } finally {
      // Live setup can synchronously replace the login before these detached scopes are published.
      if (!committed) for (const scope of staged) scope.stop();
    }
  }

  function refresh(): Promise<void> {
    const key = session.value, userId = owner.value;
    if (disposed || !key || !userId) return Promise.resolve();
    if (pending) return pending;
    const current = ++generation, request = new AbortController();
    const valid = () => !disposed && current === generation && session.value === key;
    const task = Promise.resolve().then(async () => {
      if (!valid() || request.signal.aborted) return;
      try {
        const next = await boundedVerification(async () => {
          await ensureSession?.();
          const snapshot: LiveMissionIdentity[] = [];
          for (let page = 1; ; page++) {
            if (!valid() || request.signal.aborted || !token.value) throw new Error("REQUESTER_ASSIGNMENT_ABORTED");
            const result = await (runtime.list ?? listRequesterMissions)(token.value, page, undefined, request.signal);
            if (!valid() || request.signal.aborted) throw new Error("REQUESTER_ASSIGNMENT_ABORTED");
            for (const mission of result.items as Mission[]) {
              if (mission.requesterId === userId && isActiveMission(mission.status))
                snapshot.push({ id: mission.id, rescuerId: mission.rescuerId, requesterId: mission.requesterId });
            }
            // Active assignments sort before terminal history. Never commit a partial page set.
            if (page >= result.totalPages || result.items.some((item) => !isActiveMission(item.status))) break;
          }
          return snapshot;
        }, request);
        if (!valid()) return;
        reconcile(next, valid);
        if (!valid()) return;
        verified.value = true; error.value = null;
      } catch {
        if (valid()) {
          verified.value = false;
          stopAll();
          if (valid()) error.value = "وضعیت مأموریت‌ها تأیید نشد؛ اشتراک موقعیت متوقف شد. دوباره بررسی کنید.";
        }
      } finally {
        if (valid()) { controller = null; pending = null; refreshing.value = false; }
      }
    });
    controller = request; pending = task; refreshing.value = true;
    return task;
  }
  function isSharingMission(id: string): boolean { return publishers.value.get(id)?.live.sharing.value ?? false; }
  function gpsError(id: string): string | null { return publishers.value.get(id)?.live.error.value ?? null; }
  function retry(id: string): void {
    if (disposed || !session.value || pending) return;
    const live = publishers.value.get(id)?.live;
    if (!live) { void refresh(); return; }
    if (live.connected.value && !live.recoveryPending.value) live.startSharing();
    else void live.start();
  }
  watch(session, (next) => {
    invalidate();
    stopAll();
    verified.value = false;
    refreshing.value = false;
    error.value = null;
    if (next) void refresh();
  }, { immediate: true, flush: "sync" });
  const timer = setInterval(() => { if (session.value) void refresh(); }, POLL_MS);
  timer.unref?.();
  onScopeDispose(() => { disposed = true; clearInterval(timer); invalidate(); verified.value = false; stopAll(); });
  return { missions, publishers, refreshing, verified, error, refresh, isSharingMission, gpsError, retry };
}
