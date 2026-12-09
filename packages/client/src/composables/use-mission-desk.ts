import { computed, getCurrentScope, onScopeDispose, ref, watch, type Ref } from "vue";
import type { CancellationReason, Mission } from "@shared/index";
import { ApiError } from "../api/http";
import { readMissionInformation } from "../api/mission-information-read";
import { decodeAccessTokenClaims } from "./device-identity";
import { advanceRescuerMission, cancelRescuerMission, listRescuerCancellationReasons, listRescuerMissions } from "../api/mission";
import { sosApiErrorMessage } from "../sos/sos-form";

const NEXT_STATUS = {
  pending: "on_the_way", on_the_way: "arrived", arrived: "in_progress", in_progress: "completed"
} as const satisfies Partial<Record<Mission["status"], Mission["status"]>>;

const ACTIVE = new Set<Mission["status"]>(["pending", "on_the_way", "arrived", "in_progress"]);
export function isActiveMission(status: Mission["status"]): boolean { return ACTIVE.has(status); }

/** Session-scoped mission panel: never carry a cancellation or response across a changed account. */
export function useMissionDesk(token: Ref<string | null>, userId: Ref<string | null>,
  ensureSession?: () => Promise<unknown>) {
  const missions = ref<Mission[]>([]);
  const loading = ref(false);
  const progressing = ref(false);
  const progressError = ref<string | null>(null);
  const progressBlocked = ref(false);
  const error = ref<string | null>(null);
  const cancellationOpen = ref(false);
  const reasonLoading = ref(false);
  const cancelling = ref(false);
  const cancellationError = ref<string | null>(null);
  const cancelledMissionId = ref<string | null>(null);
  const completedMissionId = ref<string | null>(null);
  // A terminal room event is authoritative enough to stop further writes, but
  // the displayed outcome still needs an HTTP read before it can be confirmed.
  const terminalHold = ref<string | null>(null);
  const cancellationMissionId = ref<string | null>(null);
  const reasons = ref<CancellationReason[]>([]);
  const reasonId = ref("");
  const customReason = ref("");
  const blocked = ref(false);
  const cancellationNeedsRefresh = computed(() => blocked.value);
  // List reads, reason reads and panel sessions have different lifetimes. Opening a
  // dialog must not invalidate a list read without clearing its loading indicator.
  let disposed = false;
  let reasonController: AbortController | null = null;
  let reasonPending: Promise<void> | null = null;
  let listController: AbortController | null = null;
  let listPending: Promise<void> | null = null;
  let listVerifiesCancellation = true;
  let listGeneration = 0;
  let reasonGeneration = 0;
  let sessionGeneration = 0;
  // Treat bearer renewal in the same session as continuous, but discard private
  // state synchronously if the owner, session, or token availability changes.
  const sessionKey = computed(() => {
    const owner = userId.value;
    const bearer = token.value;
    if (!owner || !bearer) return null;
    const claims = decodeAccessTokenClaims(bearer);
    // JWT-shaped tokens must have a readable, matching owner and session
    // before they may fetch private rows; opaque bearers keep their caller's owner.
    if (bearer.includes(".") && (claims?.sub !== owner || typeof claims.sessionId !== "string")) return null;
    return JSON.stringify([owner, claims?.sessionId ?? null]);
  });
  watch(sessionKey, () => reset(), { flush: "sync" });
  const activeMission = computed(() => missions.value.find((item) => isActiveMission(item.status)) ?? null);
  const nextStatus = computed(() => activeMission.value ? NEXT_STATUS[activeMission.value.status as keyof typeof NEXT_STATUS] ?? null : null);
  const canAdvance = computed(() => !disposed && !!nextStatus.value && !!sessionKey.value && !progressing.value &&
    !loading.value && !error.value && !terminalHold.value &&
    !progressBlocked.value && !blocked.value && !cancellationOpen.value && !cancelling.value);
  const selectedReason = computed(() => reasons.value.find((item) => item.id === reasonId.value));
  // The confirmation belongs to the mission that was active when the dialog opened,
  // never a replacement that appears during a list refresh.
  const missionChanged = computed(() => cancellationOpen.value && cancellationMissionId.value !== activeMission.value?.id);
  const canCancel = computed(() => !disposed && cancellationOpen.value && !missionChanged.value && !reasonLoading.value && !cancelling.value &&
    !blocked.value && !progressing.value && !loading.value && !error.value && !terminalHold.value &&
    !!activeMission.value && !!sessionKey.value && !!selectedReason.value &&
    (!selectedReason.value.requiresCustomText ||
      (customReason.value.trim().length >= 10 && customReason.value.trim().length <= 200)));

  function invalidateList(): void {
    ++listGeneration;
    const controller = listController;
    listController = null; listPending = null;
    controller?.abort();
    loading.value = false;
  }

  function load(): Promise<void> {
    if (disposed || progressing.value) return Promise.resolve(); // Never verify an uncommitted step.
    if (listPending && (listVerifiesCancellation || cancelling.value)) return listPending;
    if (listPending) {
      // A post-write verification must not join a read admitted during that write,
      // including one reentered synchronously from invalidation's loading change.
      invalidateList();
      if (listPending) return listPending;
    }
    // Reads made during cancellation are never post-conflict verification.
    const verifiesCancellation = !cancelling.value;
    const owner = userId.value;
    if (!owner || !sessionKey.value) {
      invalidateList(); missions.value = []; error.value = null;
      return Promise.resolve();
    }
    const current = ++listGeneration, controller = new AbortController();
    const valid = () => !disposed && !controller.signal.aborted && current === listGeneration && userId.value === owner && !!sessionKey.value;
    const task = Promise.resolve().then(async () => {
      try {
        if (!valid()) return;
        const page = await readMissionInformation(async signal => {
          await ensureSession?.();
          if (!valid() || signal.aborted || !token.value) throw new DOMException("Mission list cancelled", "AbortError");
          return listRescuerMissions(token.value, 1, signal);
        }, controller.signal);
        if (!valid()) return;
        missions.value = page.items;
        if (!valid()) return;
        // A still-active list cannot silently dismiss a terminal room event.
        if (terminalHold.value && !page.items.some((item) => item.id === terminalHold.value && isActiveMission(item.status))) {
          terminalHold.value = null;
        }
        if (!valid()) return;
        if (completedMissionId.value && page.items.some((item) => isActiveMission(item.status) && item.id !== completedMissionId.value)) {
          completedMissionId.value = null;
        }
        if (!valid()) return;
        progressBlocked.value = false;
        if (!valid()) return;
        progressError.value = null;
        if (!valid()) return;
        if (blocked.value && verifiesCancellation) {
          blocked.value = false;
          if (!valid()) return;
          cancellationError.value = null;
        }
        if (!valid()) return;
        if (cancelledMissionId.value && page.items.some((item) => isActiveMission(item.status) && item.id !== cancelledMissionId.value)) {
          cancelledMissionId.value = null;
        }
      } catch (cause) {
        if (valid()) error.value = sosApiErrorMessage(cause, "بارگذاری مأموریت‌ها ممکن نشد؛ دوباره تلاش کنید.");
      } finally {
        if (current === listGeneration) { listPending = null; listController = null; loading.value = false; }
      }
    });
    listPending = task; listController = controller; listVerifiesCancellation = verifiesCancellation;
    loading.value = true;
    if (valid()) error.value = null;
    return task;
  }

  function markTerminalEvent(id: string): void {
    if (disposed || !sessionKey.value || activeMission.value?.id !== id) return;
    // Do not let an earlier list reply resurrect a mission after its private
    // room reported a terminal transition. A fresh read must verify the outcome.
    invalidateList();
    terminalHold.value = id;
    invalidateReasons(); reasons.value = []; reasonId.value = ""; customReason.value = "";
  }

  async function advanceStatus(): Promise<void> {
    if (!canAdvance.value) return;
    const mission = activeMission.value!;
    const status = nextStatus.value!;
    const bearer = token.value!;
    const owner = userId.value;
    const session = sessionGeneration;
    // A list started before this write cannot restore a pre-commit status.
    invalidateList();
    error.value = null;
    progressing.value = true;
    progressError.value = null;
    try {
      const persisted = await advanceRescuerMission(bearer, mission.id, status);
      if (session !== sessionGeneration || userId.value !== owner) return;
      if (activeMission.value?.id !== mission.id) {
        progressBlocked.value = true;
        progressError.value = "مأموریت تغییر کرده است؛ برای بررسی وضعیت، فهرست را تازه کنید.";
        return;
      }
      missions.value = missions.value.map((item) => item.id === mission.id ? persisted : item);
      if (persisted.status === "completed") {
        completedMissionId.value = mission.id;
        // This HTTP acknowledgement confirms the terminal room signal.
        if (terminalHold.value === mission.id) terminalHold.value = null;
      }
    } catch (cause) {
      if (session !== sessionGeneration || userId.value !== owner) return;
      // Even a network failure might have committed. Do not guess or resend the old step.
      progressBlocked.value = true;
      progressError.value = cause instanceof ApiError && (cause.status === 409 || cause.status === 404)
        ? "وضعیت مأموریت تغییر کرده یا مأموریت دیگر در دسترس نیست؛ فهرست را تازه کنید. هیچ مرحلهٔ تازه‌ای تأیید نشد."
        : "ثبت وضعیت تأیید نشد؛ پیش از تلاش دوباره فهرست را تازه کنید تا از وضعیت سرور مطمئن شوید.";
    } finally {
      if (session === sessionGeneration) progressing.value = false;
    }
  }

  function invalidateReasons(): void {
    ++reasonGeneration;
    const controller = reasonController;
    reasonController = null; reasonPending = null; reasonLoading.value = false;
    controller?.abort();
  }

  function showCancellation(): Promise<void> {
    if (disposed) return Promise.resolve();
    if (reasonPending) return reasonPending;
    const owner = userId.value, bearer = token.value, missionId = activeMission.value?.id;
    if (!owner || !bearer || !missionId || !sessionKey.value || cancelling.value || progressing.value ||
        loading.value || error.value || terminalHold.value) return Promise.resolve();
    const current = ++reasonGeneration, controller = new AbortController();
    const valid = () => !disposed && current === reasonGeneration && cancellationOpen.value &&
      userId.value === owner && activeMission.value?.id === missionId && cancellationMissionId.value === missionId;
    const task = Promise.resolve().then(async () => {
      try {
        if (!valid()) return;
        const result = await listRescuerCancellationReasons(bearer, controller.signal);
        if (valid()) reasons.value = result;
      } catch (cause) {
        if (valid()) cancellationError.value = sosApiErrorMessage(cause, "دریافت دلایل ممکن نشد؛ دوباره تلاش کنید.");
      } finally {
        if (current === reasonGeneration) { reasonPending = null; reasonController = null; reasonLoading.value = false; }
      }
    });
    // Register ownership before publishing reactive dialog/loading state.
    reasonPending = task; reasonController = controller;
    cancellationMissionId.value = missionId;
    if (current !== reasonGeneration) return task;
    cancellationOpen.value = true;
    if (!valid()) return task;
    reasonId.value = "";
    if (!valid()) return task;
    customReason.value = "";
    if (!valid()) return task;
    reasons.value = [];
    if (!valid()) return task;
    cancellationError.value = null;
    if (valid()) reasonLoading.value = true;
    return task;
  }

  function dismissCancellation(): void {
    if (cancelling.value) return;
    invalidateReasons();
    cancellationOpen.value = false; cancellationMissionId.value = null;
    cancellationError.value = null; reasons.value = []; reasonId.value = ""; customReason.value = "";
  }
  watch(() => activeMission.value?.id, id => {
    if (cancellationOpen.value && cancellationMissionId.value !== id) {
      invalidateReasons(); reasons.value = []; reasonId.value = ""; customReason.value = "";
    }
  }, { flush: "sync" });

  async function confirmCancellation(): Promise<void> {
    if (!canCancel.value) return;
    const mission = activeMission.value!;
    const reason = selectedReason.value!;
    const bearer = token.value!;
    const owner = userId.value;
    const session = sessionGeneration;
    // A list started before this cancellation is not a post-conflict verification.
    invalidateList();
    cancelling.value = true;
    cancellationError.value = null;
    try {
      await cancelRescuerMission(bearer, mission.id, reason.id,
        reason.requiresCustomText ? customReason.value.trim() : undefined);
      if (session !== sessionGeneration || userId.value !== owner ||
          cancellationMissionId.value !== mission.id || activeMission.value?.id !== mission.id) return;
      // A pre-commit list can arrive after the mutation and resurrect the old
      // active status. Ignore it; a later explicit refresh reads the committed row.
      invalidateList();
      error.value = null;
      missions.value = missions.value.map((item) => item.id === mission.id
        ? { ...item, status: "cancelled_by_rescuer", cancelledBy: "rescuer", cancellationReasonId: reason.id }
        : item);
      cancelledMissionId.value = mission.id;
      // An acknowledged cancellation is stronger than an earlier unverified
      // room event. Do not leave its warning over the confirmed outcome.
      if (terminalHold.value === mission.id) terminalHold.value = null;
      cancellationOpen.value = false;
      cancellationMissionId.value = null;
    } catch (cause) {
      if (session !== sessionGeneration || userId.value !== owner ||
          cancellationMissionId.value !== mission.id || activeMission.value?.id !== mission.id) return;
      // A lost response is not proof that the cancellation failed: the server may
      // already have reassigned the mission. Never invite a duplicate write until
      // a fresh list verifies what actually happened (as for progress writes).
      invalidateList();
      blocked.value = true;
      cancellationError.value = cause instanceof ApiError && (cause.status === 409 || cause.status === 404)
        ? "وضعیت مأموریت تغییر کرده یا دیگر در دسترس نیست؛ فهرست را تازه کنید. هیچ لغو تازه‌ای تأیید نشد."
        : "پاسخ ثبت لغو دریافت نشد؛ ممکن است درخواست در سرور ثبت شده باشد. پیش از تلاش دوباره وضعیت مأموریت را تازه کنید.";
    } finally {
      if (session === sessionGeneration) cancelling.value = false;
    }
  }

  function reset(): void {
    ++sessionGeneration;
    invalidateList();
    invalidateReasons();
    missions.value = [];
    loading.value = false;
    progressing.value = false;
    progressBlocked.value = false;
    progressError.value = null;
    error.value = null;
    cancelledMissionId.value = null;
    completedMissionId.value = null;
    terminalHold.value = null;
    cancellationMissionId.value = null;
    cancellationOpen.value = false;
    reasonLoading.value = false;
    cancelling.value = false;
    cancellationError.value = null;
    reasons.value = [];
    reasonId.value = "";
    customReason.value = "";
    blocked.value = false;
  }

  if (getCurrentScope()) onScopeDispose(() => { disposed = true; reset(); });

  return { missions, activeMission, nextStatus, canAdvance, progressing, progressError, advanceStatus, loading, error, cancellationOpen, reasonLoading, cancelling,
    cancellationError, cancellationNeedsRefresh, cancelledMissionId, completedMissionId, terminalHold, missionChanged, reasons, reasonId, customReason, selectedReason,
    canCancel, load, markTerminalEvent, showCancellation, dismissCancellation, confirmCancellation, reset };
}
