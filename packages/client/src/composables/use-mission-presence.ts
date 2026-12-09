import { computed, onScopeDispose, ref, watch, type Ref } from "vue";
import type { MissionPresence } from "@shared/index";
import { readMissionInformation } from "@/api/mission-information-read";
import { getMissionPresence } from "@/api/mission";
import { missionPresenceBadge } from "@/mission/presence";
import { decodeAccessTokenClaims } from "./device-identity";

/** Periodic scoped status reads. A stale/failed read cannot label somebody offline or cancel a mission. */
export function useMissionPresence(missionId: Ref<string | null>, token: Ref<string | null>,
  userId: Ref<string | null>, read = getMissionPresence) {
  const snapshot = ref<MissionPresence | null>(null);
  const now = ref(Date.now());
  let epoch = 0, lifetime = 0, disposed = false;
  let pending: Promise<void> | null = null;
  let controller: AbortController | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  // Presence is private to this mission and account. A renewed bearer for the
  // same JWT session is not a new panel (nor a reason to erase a known status).
  const identity = computed(() => {
    const id = missionId.value;
    const bearer = token.value;
    const owner = userId.value;
    if (!id || !bearer || !owner) return null;
    const claims = decodeAccessTokenClaims(bearer);
    if (bearer.includes(".") && (claims?.sub !== owner || typeof claims.sessionId !== "string")) return null;
    return JSON.stringify([id, owner, claims?.sessionId ?? null]);
  });
  function refresh(): Promise<void> {
    const id = missionId.value, currentIdentity = identity.value;
    if (disposed || !id || !token.value || !currentIdentity) return Promise.resolve();
    if (pending) return pending;
    const abort = new AbortController(), current = ++epoch;
    const valid = () => !disposed && current === epoch && !abort.signal.aborted && identity.value === currentIdentity;
    const task = Promise.resolve().then(async () => {
      try {
        if (!valid()) return;
        const result = await readMissionInformation(async signal => {
          const bearer = token.value!;
          try { return await read(bearer, id, signal); }
          catch (cause) {
            // Renewed credentials may repair a rejected read, but never start a
            // new budget or survive a privacy boundary / expired operation.
            if (!valid() || signal.aborted || !token.value || token.value === bearer) throw cause;
            return read(token.value, id, signal);
          }
        }, abort.signal);
        if (!valid()) return;
        now.value = Date.now();
        if (valid()) snapshot.value = result.missionId === id ? result : null;
      } catch {
        if (valid()) snapshot.value = null;
      } finally {
        if (current === epoch) { pending = null; controller = null; }
      }
    });
    controller = abort; pending = task;
    now.value = Date.now();
    return task;
  }
  function stop(): void {
    epoch++; lifetime++;
    const abort = controller;
    controller = null; pending = null;
    if (timer !== null) clearInterval(timer);
    timer = null;
    abort?.abort();
    snapshot.value = null;
  }
  watch(identity, (next) => {
    const current = lifetime + 1;
    stop();
    if (disposed || !next || identity.value !== next || lifetime !== current) return;
    void refresh();
    // An injected read / reactive clock publication may synchronously switch
    // identity. Never install an old owner's second poller after that switch.
    if (disposed || identity.value !== next || lifetime !== current) return;
    timer = setInterval(() => { void refresh(); }, 30_000);
    timer.unref?.();
  }, { immediate: true, flush: "sync" });
  onScopeDispose(() => { disposed = true; stop(); });
  return { snapshot, now, refresh, stop,
    requester: computed(() => missionPresenceBadge(snapshot.value?.requester ?? null, now.value)),
    rescuer: computed(() => missionPresenceBadge(snapshot.value?.rescuer ?? null, now.value)) };
}
