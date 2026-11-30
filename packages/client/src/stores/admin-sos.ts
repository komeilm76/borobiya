import { computed, onScopeDispose, ref, watch } from "vue";
import { defineStore } from "pinia";
import type {
  Mission,
  MissionProposal,
  NearestResponder,
  SosRequestRecord,
  SosRequestStatus
} from "@shared/index";
import { listActiveSosMissions } from "@/api/mission";
import {
  dispatchSosResponders,
  getAdminSosRequest,
  getNearestSosResponders,
  listAdminSosRequests,
  type ListAdminSosRequestsParams
} from "@/api/admin-sos";
import { friendlyErrorMessage } from "@/api/error-message";
import { ApiError } from "@/api/http";
import { accountSessionKey } from "@/composables/device-identity";
import {
  isDispatchableSosStatus,
  parseAdminRescuerCancellationPayload,
  type AdminRescuerCancellationAlert,
  mergeSosAlertSnapshot,
  parseSosNewRequestPayload,
  playSosAlertSound,
  upsertSosAlert,
  type AlertAudioContextLike
} from "@/admin/sos-alerts";
import { MISSION_CANCELLED_BY_RESCUER_EVENT, SOS_NEW_REQUEST_EVENT } from "@/services/socket-events";
import type { RealtimeClient } from "@/services/socket";
import { useAuthStore } from "./auth";

export type AdminSosFilterStatus = "pending" | "dispatched" | "all";

export interface DispatchFeedbackBanner {
  type: "success" | "error";
  message: string;
}

export interface AdminSosRuntime {
  openSocket?: (accessToken: string) => Promise<RealtimeClient>;
  listRequests?: (
    accessToken: string,
    params: ListAdminSosRequestsParams
  ) => Promise<{ items: SosRequestRecord[]; total: number }>;
  getRequest?: (requestId: string, accessToken: string) => Promise<SosRequestRecord>;
  getNearestResponders?: (
    requestId: string,
    accessToken: string,
    signal?: AbortSignal,
    excludeAssigned?: boolean,
    search?: string,
    manual?: boolean
  ) => Promise<{ responders: NearestResponder[] }>;
  listRequestMissions?: (accessToken: string, requestId: string, includeTerminal: boolean) => Promise<Mission[]>;
  dispatchResponders?: (
    requestId: string,
    rescuerIds: string[],
    accessToken: string
  ) => Promise<{ proposals: MissionProposal[] }>;
  createAudioContext?: () => AlertAudioContextLike | null;
}

let activeOverrides: AdminSosRuntime = {};

/** Test hook allowing deterministic injection of Socket.IO, REST, & Web Audio doubles without mounting `.vue` views. */
export function configureAdminSosRuntimeForTests(overrides: AdminSosRuntime = {}): void {
  activeOverrides = overrides;
}

async function defaultOpenSocket(accessToken: string): Promise<RealtimeClient> {
  const { createRealtimeClient } = await import("@/services/socket");
  return createRealtimeClient(accessToken);
}

export const useAdminSosStore = defineStore("admin-sos", () => {
  const auth = useAuthStore();

  const requests = ref<SosRequestRecord[]>([]);
  const selectedId = ref<string | null>(null);
  const filterStatus = ref<AdminSosFilterStatus>("pending");
  const latestAlert = ref<SosRequestRecord | null>(null);
  const urgentReplacement = ref<AdminRescuerCancellationAlert | null>(null);
  const replacementByRequest = ref<Record<string, AdminRescuerCancellationAlert>>({});
  const seenCancellationMissions = new Set<string>();
  const soundMuted = ref(false);
  const connected = ref(false);
  const loading = ref(false);
  const errorMessage = ref<string | null>(null);
  const listLoaded = ref(false);
  const listFailed = ref(false);
  const listTruncated = ref(false);
  const lastSnapshotIds = ref<Set<string>>(new Set());

  const nearestResponders = ref<NearestResponder[]>([]);
  const nearestRequestId = ref<string | null>(null);
  const nearestLoading = ref(false);
  const nearestLoaded = ref(false);
  const nearestError = ref<string | null>(null);
  const responderSearch = ref("");
  const selectedResponderIds = ref<string[]>([]);
  const selectedResponderNames = ref<Record<string, string>>({});
  const selectedResponderWarnings = ref<Record<string, string>>({});
  const dispatchSubmitting = ref(false);
  const dispatchFeedback = ref<DispatchFeedbackBanner | null>(null);
  const quickDispatchFeedback = ref<DispatchFeedbackBanner | null>(null);
  const proposalsByRequestId = ref<Record<string, MissionProposal[]>>({});

  let attachedClient: RealtimeClient | null = null;
  let detachSocketListeners: (() => void) | null = null;
  let socketGeneration = 0;
  let refreshGeneration = 0;
  let nearestGeneration = 0;
  let dispatchGeneration = 0;
  let refreshingSocketAuth = false;
  let sessionGeneration = 0;
  let realtimeRetry: ReturnType<typeof setTimeout> | null = null;

  const isAdminSession = computed(
    () => auth.isAuthenticated && auth.user?.role === "admin"
  );
  const adminLoginKey = computed(() => isAdminSession.value
    ? accountSessionKey(auth.user?.id ?? null, auth.accessToken) : null);
  let disposed = false;

  const visibleRequests = computed(() => {
    if (filterStatus.value === "pending") {
      return requests.value.filter(
        (item) => item.status === "pending" || item.status === "cancelled_by_rescuer"
      );
    }
    if (filterStatus.value === "dispatched") {
      return requests.value.filter((item) => item.status === "dispatched");
    }
    return requests.value;
  });

  // A read can be successful yet incomplete (100-row cap), or merged with rows
  // from an earlier page/socket event not present in its latest server snapshot.
  const queueVerified = computed(() => listLoaded.value && !loading.value && !listFailed.value &&
    !listTruncated.value && visibleRequests.value.every((row) => lastSnapshotIds.value.has(row.id)));

  const pendingCount = computed(
    () =>
      requests.value.filter(
        (item) => item.status === "pending" || item.status === "cancelled_by_rescuer"
      ).length
  );

  const dispatchedCount = computed(
    () => requests.value.filter((item) => item.status === "dispatched").length
  );

  const selectedRequest = computed(
    () => requests.value.find((item) => item.id === selectedId.value) ?? null
  );

  const selectedRequestProposals = computed<MissionProposal[]>(() =>
    selectedId.value ? proposalsByRequestId.value[selectedId.value] ?? [] : []
  );

  const canDispatchSelected = computed(
    () =>
      Boolean(selectedRequest.value) &&
      isDispatchableSosStatus(selectedRequest.value!.status) &&
      selectedResponderIds.value.length > 0 &&
      !dispatchSubmitting.value
  );

  async function withAdminAuthRetry<T>(run: (token: string) => Promise<T>): Promise<T | null> {
    const token = auth.accessToken;
    const owner = auth.user?.id ?? null;
    const session = accountSessionKey(owner, token);
    if (!token || !session || !isAdminSession.value) return null;
    const generation = sessionGeneration;
    const current = () => generation === sessionGeneration && isAdminSession.value &&
      auth.user?.id === owner && accountSessionKey(owner, auth.accessToken) === session;

    try {
      const result = await run(token);
      return current() ? result : null;
    } catch (err) {
      if (!current()) return null;
      if (err instanceof ApiError && err.status === 401) {
        const refreshed = await auth.refreshSession();
        // A cookie refresh can discover a different admin (or a new login for
        // this same admin). Never replay a pending dispatch using that identity.
        if (!current()) return null;
        if (refreshed && auth.accessToken) {
          const result = await run(auth.accessToken);
          return current() ? result : null;
        }
      }
      throw err;
    }
  }

  async function fetchListWithAuthRetry(status?: SosRequestStatus) {
    const listFn = activeOverrides.listRequests ?? listAdminSosRequests;
    return withAdminAuthRetry((token) => listFn(token, { status, page: 1, limit: 100 }));
  }

  async function refreshRequests(statusOverride?: AdminSosFilterStatus): Promise<void> {
    if (!isAdminSession.value) return;
    const gen = ++refreshGeneration;
    loading.value = true;
    errorMessage.value = null;

    // Manual reloads and socket-triggered refreshes must read the same server
    // subset as the active queue, not the first page of all SOS requests.
    const targetFilter = statusOverride ?? filterStatus.value;
    try {
      const response = await fetchListWithAuthRetry(
        targetFilter && targetFilter !== "all" && targetFilter !== "pending"
          ? targetFilter
          : undefined
      );
      if (gen !== refreshGeneration || !response) return;
      // A response begun before an urgent socket event is invalidated by its generation.
      // A new server snapshot also resolves alerts already re-dispatched by another admin.
      for (const item of response.items) {
        if (replacementByRequest.value[item.id] && item.status !== "cancelled_by_rescuer") {
          resolveReplacement(item.id);
        }
      }
      requests.value = mergeSosAlertSnapshot(requests.value, response.items);
      listLoaded.value = true;
      listFailed.value = false;
      listTruncated.value = response.total > response.items.length;
      lastSnapshotIds.value = new Set(response.items.map((item) => item.id));
      // Keep the overview unselected until the operator explicitly chooses an SOS.
    } catch (err) {
      if (gen !== refreshGeneration) return;
      listFailed.value = true;
      errorMessage.value = friendlyErrorMessage(
        err,
        "دریافت فهرست درخواست‌های اضطراری انجام نشد."
      );
    } finally {
      if (gen === refreshGeneration) {
        loading.value = false;
      }
    }
  }

  function invalidateListAfterConfirmedDispatch(): void {
    // The committed status must not be overwritten by a pre-dispatch list response.
    // Its finally block is generation-guarded too, so settle the spinner here and
    // require a fresh read before treating the retained snapshot as verified.
    refreshGeneration++;
    if (loading.value) {
      loading.value = false;
      listLoaded.value = false;
    }
  }

  async function loadNearestResponders(requestId?: string | null): Promise<void> {
    // Even an empty selection invalidates the previous request: otherwise a late HTTP reply
    // repopulates the picker with responders for an SOS that is no longer selected.
    const gen = ++nearestGeneration;
    const targetId = requestId ?? selectedId.value;
    nearestLoaded.value = false;
    nearestRequestId.value = null;
    if (!isAdminSession.value || !targetId) {
      nearestResponders.value = [];
      clearResponderSelection();
      nearestError.value = null;
      nearestLoading.value = false;
      return;
    }

    nearestLoading.value = true;
    nearestError.value = null;

    const nearestFn = activeOverrides.getNearestResponders ?? getNearestSosResponders;
    const search = responderSearch.value;
    try {
      const response = await withAdminAuthRetry((token) => search
        ? nearestFn(targetId, token, undefined, false, search, true)
        : nearestFn(targetId, token));
      if (gen !== nearestGeneration || !response) return;
      nearestResponders.value = response.responders;
      nearestRequestId.value = targetId;
      nearestLoaded.value = true;
      // Retain selections from earlier searches; the dispatch endpoint rechecks availability.
      // Clearing these here would silently discard a chosen rescuer outside the nearest ten.
    } catch (err) {
      if (gen !== nearestGeneration) return;
      nearestResponders.value = [];
      nearestRequestId.value = null;
      nearestError.value = friendlyErrorMessage(
        err,
        "دریافت فهرست نزدیک‌ترین امدادگران انجام نشد."
      );
    } finally {
      if (gen === nearestGeneration) {
        nearestLoading.value = false;
      }
    }
  }

  function setResponderSearch(value: string): void {
    responderSearch.value = value.trim();
    nearestGeneration++; // a previous query cannot overwrite results for the new term
    nearestLoading.value = false;
    nearestLoaded.value = false;
    nearestRequestId.value = null;
    nearestError.value = null;
    nearestResponders.value = [];
  }

  function toggleResponderSelection(userId: string): void {
    if (selectedResponderIds.value.includes(userId)) {
      selectedResponderIds.value = selectedResponderIds.value.filter((id) => id !== userId);
      const remaining = { ...selectedResponderNames.value };
      delete remaining[userId];
      selectedResponderNames.value = remaining;
      const warnings = { ...selectedResponderWarnings.value };
      delete warnings[userId];
      selectedResponderWarnings.value = warnings;
    } else {
      const responder = nearestResponders.value.find((item) => item.userId === userId);
      if (!responder) return; // only displayed candidates can be selected
      selectedResponderIds.value = [...selectedResponderIds.value, userId];
      selectedResponderNames.value = { ...selectedResponderNames.value, [userId]: responder.username };
      const caveats = [
        responder.categoryName === null ? "تخصص مرتبط ثبت نشده" : null,
        responder.distance === null ? "فاصله و موقعیت بررسی نشده" : null
      ].filter(Boolean).join("؛ ");
      if (caveats) selectedResponderWarnings.value = { ...selectedResponderWarnings.value, [userId]: caveats };
    }
  }

  function selectAllNearestResponders(): void {
    for (const responder of nearestResponders.value) {
      if (!selectedResponderIds.value.includes(responder.userId)) toggleResponderSelection(responder.userId);
    }
  }

  function clearResponderSelection(): void {
    selectedResponderIds.value = [];
    selectedResponderNames.value = {};
    selectedResponderWarnings.value = {};
  }

  function retainRequestProposals(requestId: string, incoming: readonly MissionProposal[]): void {
    // Dispatch responses contain only the rescuers in that submission. Replacing
    // the whole cache would remove earlier "proposal sent" indicators in the list.
    const byRescuer = new Map((proposalsByRequestId.value[requestId] ?? [])
      .map((proposal) => [proposal.rescuerId, proposal] as const));
    for (const proposal of incoming) byRescuer.set(proposal.rescuerId, proposal);
    proposalsByRequestId.value = {
      ...proposalsByRequestId.value,
      [requestId]: [...byRescuer.values()]
    };
  }

  async function dispatchSelectedResponders(): Promise<boolean> {
    const activeRequest = selectedRequest.value;
    if (!activeRequest || !isAdminSession.value || !isDispatchableSosStatus(activeRequest.status) ||
      selectedResponderIds.value.length === 0 || dispatchSubmitting.value) {
      return false;
    }

    const idsToDispatch = [...selectedResponderIds.value];
    const gen = ++dispatchGeneration;
    dispatchSubmitting.value = true;
    dispatchFeedback.value = null;
    quickDispatchFeedback.value = null;

    const dispatchFn = activeOverrides.dispatchResponders ?? dispatchSosResponders;
    try {
      const response = await withAdminAuthRetry((token) =>
        dispatchFn(activeRequest.id, idsToDispatch, token)
      );
      // Logout/reset may occur while the request is on the wire. Never hydrate private SOS
      // data into a newly initialized admin session from an earlier session's response.
      if (!response || gen !== dispatchGeneration || !isAdminSession.value) return false;

      retainRequestProposals(activeRequest.id, response.proposals);

      const updatedRecord: SosRequestRecord = {
        ...activeRequest,
        status: "dispatched"
      };
      const { items } = upsertSosAlert(requests.value, updatedRecord);
      requests.value = items;
      invalidateListAfterConfirmedDispatch();
      resolveReplacement(activeRequest.id);
      // The dispatcher may have selected another SOS while this request was in flight. The
      // first SOS still needs its updated status, but the new selection and banner are its own.
      if (selectedId.value === activeRequest.id) {
        clearResponderSelection();
        dispatchFeedback.value = {
          type: "success",
          message: `پیشنهاد مأموریت با موفقیت برای ${response.proposals.length} امدادگر ارسال شد.`
        };
      }
      return true;
    } catch (err) {
      if (gen === dispatchGeneration && isAdminSession.value && selectedId.value === activeRequest.id) {
        dispatchFeedback.value = {
          type: "error",
          message: friendlyErrorMessage(err, "ارسال پیشنهاد مأموریت انجام نشد.")
        };
      }
      return false;
    } finally {
      if (gen === dispatchGeneration) dispatchSubmitting.value = false;
    }
  }

  function handleIncomingPayload(payload: unknown): void {
    if (!adminLoginKey.value) return;
    const parsed = parseSosNewRequestPayload(payload);
    if (!parsed) return;

    const { items, isNew, record } = upsertSosAlert(requests.value, parsed);
    requests.value = items;

    // An incoming alert appears in the queue/map, but does not silently select
    // it or expose its nearby responders before an operator opens it.
    if (isNew) {
      latestAlert.value = record;
      void playSosAlertSound(record.severity, {
        muted: soundMuted.value,
        createContext: activeOverrides.createAudioContext
      });
    } else if (latestAlert.value?.id === record.id) {
      latestAlert.value = record;
    }
  }

  /** A deliberate one-click replacement action, not an automatic response to a socket alert. */
  async function redispatchNearest(requestId: string): Promise<boolean> {
    if (!isAdminSession.value || !auth.accessToken || dispatchSubmitting.value ||
      !(replacementByRequest.value[requestId] || requests.value.some((item) =>
        item.id === requestId && item.status === "cancelled_by_rescuer"))) return false;
    const session = sessionGeneration;
    const alertMissionId = replacementByRequest.value[requestId]?.missionId ?? null;
    const gen = ++dispatchGeneration;
    dispatchSubmitting.value = true;
    quickDispatchFeedback.value = null;
    dispatchFeedback.value = null;
    const current = () => gen === dispatchGeneration && session === sessionGeneration && isAdminSession.value &&
      (replacementByRequest.value[requestId]?.missionId ?? null) === alertMissionId;
    const fail = (message: string) => {
      // Complete the request for its original SOS, but never show its feedback
      // in the context of another SOS selected while the network call ran.
      if (current() && selectedId.value === requestId) quickDispatchFeedback.value = { type: "error", message };
      return false;
    };
    try {
      const getRequest = activeOverrides.getRequest ?? getAdminSosRequest;
      const record = await withAdminAuthRetry((token) => getRequest(requestId, token));
      if (!record || !current()) return false;
      if (record.id !== requestId) return fail("شناسهٔ درخواست پاسخ سرور مطابقت ندارد.");
      requests.value = upsertSosAlert(requests.value, record).items;
      if (record.status !== "cancelled_by_rescuer") {
        const denied = fail("وضعیت درخواست تغییر کرده است؛ اعزام جایگزین مجاز نیست. صفحه را تازه‌سازی کنید.");
        resolveReplacement(requestId);
        return denied;
      }
      // Exclude every previously assigned rescuer, not only the latest cancel event: a
      // freed rescuer can otherwise reappear among the nearest ten immediately after cancelling.
      const listMissions = activeOverrides.listRequestMissions ?? listActiveSosMissions;
      const past = await withAdminAuthRetry((token) => listMissions(token, requestId, true));
      if (!past || !current()) return false;
      const excluded = new Set(past.map((mission) => mission.rescuerId));
      const latestCancelledRescuer = replacementByRequest.value[requestId]?.rescuerId;
      if (latestCancelledRescuer) excluded.add(latestCancelledRescuer);
      const nearest = activeOverrides.getNearestResponders ?? getNearestSosResponders;
      const result = await withAdminAuthRetry((token) => nearest(requestId, token, undefined, true));
      if (!result || !current()) return false;
      const candidates = [...new Set(result.responders.map((responder) => responder.userId))]
        .filter((id) => !excluded.has(id)).slice(0, 10);
      if (!candidates.length) return fail("امدادگر جدید واجد شرایطی در میان نزدیک‌ترین افراد یافت نشد؛ انتخاب دستی را بررسی کنید.");
      const dispatch = activeOverrides.dispatchResponders ?? dispatchSosResponders;
      const sent = await withAdminAuthRetry((token) => dispatch(requestId, candidates, token));
      if (!sent || !current()) return false;
      retainRequestProposals(requestId, sent.proposals);
      requests.value = upsertSosAlert(requests.value, { ...record, status: "dispatched" }).items;
      invalidateListAfterConfirmedDispatch();
      resolveReplacement(requestId);
      if (selectedId.value === requestId) {
        quickDispatchFeedback.value = { type: "success",
          message: `پیشنهاد جایگزین برای ${sent.proposals.length} امدادگر جدید ارسال شد.` };
      }
      return true;
    } catch (err) {
      return fail(friendlyErrorMessage(err, "اعزام جایگزین انجام نشد؛ دوباره تلاش کنید."));
    } finally {
      if (gen === dispatchGeneration) dispatchSubmitting.value = false;
    }
  }

  function resolveReplacement(requestId: string): void {
    if (!replacementByRequest.value[requestId]) return;
    const next = { ...replacementByRequest.value };
    delete next[requestId];
    replacementByRequest.value = next;
    if (urgentReplacement.value?.sosRequestId === requestId) urgentReplacement.value = null;
  }

  function handleRescuerCancellation(payload: unknown): void {
    if (!adminLoginKey.value) return;
    const alert = parseAdminRescuerCancellationPayload(payload);
    if (!alert || seenCancellationMissions.has(alert.missionId)) return;
    seenCancellationMissions.add(alert.missionId);
    // Drop any list read started before the committed cancellation broadcast.
    refreshGeneration++;
    replacementByRequest.value = { ...replacementByRequest.value, [alert.sosRequestId]: alert };
    urgentReplacement.value = alert;
    // A second rescuer may still be active on this SOS. Do not fabricate a
    // dispatchable status until the authoritative admin read confirms it.
    void playSosAlertSound("high", {
      muted: soundMuted.value,
      createContext: activeOverrides.createAudioContext
    });
    const session = sessionGeneration;
    // The list is capped at 100 and may be filtered; fetch the exact affected SOS so
    // the alert can always deep-link to a real, server-validated record.
    const getRequest = activeOverrides.getRequest ?? getAdminSosRequest;
    void withAdminAuthRetry((token) => getRequest(alert.sosRequestId, token))
      .then((record) => {
        if (session !== sessionGeneration || !isAdminSession.value || !record ||
            replacementByRequest.value[record.id]?.missionId !== alert.missionId) return;
        if (record.status !== "cancelled_by_rescuer") {
          resolveReplacement(record.id);
        }
        requests.value = upsertSosAlert(requests.value, record).items;
      })
      .catch(() => {
        if (session === sessionGeneration && isAdminSession.value) {
          errorMessage.value = "جزئیات درخواست لغوشده دریافت نشد؛ فهرست را دوباره بارگذاری کنید.";
        }
      });
    void refreshRequests();
  }

  function dismissUrgentReplacement(): void {
    urgentReplacement.value = null;
  }

  function scheduleRealtimeRetry(): void {
    if (realtimeRetry || !isAdminSession.value) return;
    const gen = socketGeneration;
    realtimeRetry = setTimeout(() => {
      realtimeRetry = null;
      if (gen === socketGeneration && isAdminSession.value) void attachRealtime();
    }, 30_000);
    realtimeRetry.unref?.();
  }

  async function attachRealtime(): Promise<void> {
    const login = adminLoginKey.value;
    if (disposed || !login || !auth.accessToken) return;
    if (attachedClient) {
      attachedClient.updateToken(auth.accessToken);
      attachedClient.connect();
      return;
    }

    const gen = ++socketGeneration;
    const opener = activeOverrides.openSocket ?? defaultOpenSocket;
    let client: RealtimeClient;
    try {
      client = await opener(auth.accessToken);
    } catch {
      // API polling cannot provide socket presence/alerts. Retry a failed socket setup.
      if (gen === socketGeneration) scheduleRealtimeRetry();
      return;
    }

    const currentSocket = () => gen === socketGeneration && adminLoginKey.value === login && !disposed;
    if (!currentSocket()) {
      client.close();
      return;
    }

    attachedClient = client;

    const onConnect = () => {
      if (!currentSocket()) return;
      if (realtimeRetry) clearTimeout(realtimeRetry);
      realtimeRetry = null;
      connected.value = true;
      void refreshRequests();
    };
    const onDisconnect = (reason?: string) => {
      if (!currentSocket()) return;
      connected.value = false;
      if (reason === "io server disconnect" && !refreshingSocketAuth && isAdminSession.value) {
        scheduleRealtimeRetry();
        refreshingSocketAuth = true;
        void auth
          .refreshSession()
          .then((ok) => {
            if (currentSocket() && ok && attachedClient === client && auth.accessToken) {
              client.updateToken(auth.accessToken);
              if (client.reconnect) client.reconnect();
              else client.connect();
            }
          })
          .finally(() => {
            if (currentSocket()) refreshingSocketAuth = false;
          });
      }
    };
    const onConnectError = (err: Error & { data?: { code?: unknown } }) => {
      if (!currentSocket()) return;
      connected.value = false;
      // A rejected Socket.IO handshake does not automatically reconnect. Transient server
      // failures therefore need a bounded retry even if the bearer has not rotated.
      scheduleRealtimeRetry();
      const errorCode = typeof err.data?.code === "string" ? err.data.code : "";
      const isAuthFailure =
        errorCode === "UNAUTHORIZED" ||
        errorCode === "INVALID_ACCESS_TOKEN" ||
        /unauthorized|token|jwt|session|expired/i.test(err.message);
      if (isAuthFailure && !refreshingSocketAuth) {
        refreshingSocketAuth = true;
        void auth
          .refreshSession()
          .then((ok) => {
            if (currentSocket() && ok && attachedClient === client && auth.accessToken) {
              client.updateToken(auth.accessToken);
              if (client.reconnect) client.reconnect();
              else client.connect();
            }
          })
          .finally(() => {
            if (currentSocket()) refreshingSocketAuth = false;
          });
      }
    };
    const onNewRequest = (payload: unknown) => {
      if (currentSocket()) handleIncomingPayload(payload);
    };
    const onCancellation = (payload: unknown) => {
      if (currentSocket()) handleRescuerCancellation(payload);
    };

    client.socket.on("connect", onConnect);
    client.socket.on("disconnect", onDisconnect);
    client.socket.on("connect_error", onConnectError);
    client.socket.on(SOS_NEW_REQUEST_EVENT, onNewRequest);
    client.socket.on(MISSION_CANCELLED_BY_RESCUER_EVENT, onCancellation);

    detachSocketListeners = () => {
      client.socket.off("connect", onConnect);
      client.socket.off("disconnect", onDisconnect);
      client.socket.off("connect_error", onConnectError);
      client.socket.off(SOS_NEW_REQUEST_EVENT, onNewRequest);
      client.socket.off(MISSION_CANCELLED_BY_RESCUER_EVENT, onCancellation);
      client.close();
    };

    connected.value = client.socket.connected;
    // A refresh may have rotated the bearer while the asynchronous opener was loading.
    if (auth.accessToken) client.updateToken(auth.accessToken);
    client.connect();
  }

  function detachRealtime(): void {
    socketGeneration++;
    if (realtimeRetry) clearTimeout(realtimeRetry);
    realtimeRetry = null;
    detachSocketListeners?.();
    detachSocketListeners = null;
    attachedClient = null;
    connected.value = false;
  }

  function startMonitoring(): void {
    if (disposed || !adminLoginKey.value) return;
    void attachRealtime();
    void refreshRequests();
  }

  function resetState(): void {
    sessionGeneration++;
    refreshingSocketAuth = false;
    refreshGeneration++;
    seenCancellationMissions.clear();
    replacementByRequest.value = {};
    urgentReplacement.value = null;
    nearestGeneration++;
    dispatchGeneration++;
    quickDispatchFeedback.value = null;
    detachRealtime();
    requests.value = [];
    selectedId.value = null;
    // Queue filters belong to the login too: a new admin must start on the
    // urgent pending worklist, not inherit another session's dispatched view.
    filterStatus.value = "pending";
    latestAlert.value = null;
    errorMessage.value = null;
    loading.value = false;
    listLoaded.value = false;
    listFailed.value = false;
    listTruncated.value = false;
    lastSnapshotIds.value = new Set();
    nearestResponders.value = [];
    nearestRequestId.value = null;
    nearestLoading.value = false;
    nearestLoaded.value = false;
    nearestError.value = null;
    responderSearch.value = "";
    clearResponderSelection();
    dispatchSubmitting.value = false;
    dispatchFeedback.value = null;
    proposalsByRequestId.value = {};
  }

  function selectRequest(id: string | null): void {
    selectedId.value = id;
  }

  function setFilterStatus(next: AdminSosFilterStatus): void {
    if (filterStatus.value === next) return;
    filterStatus.value = next;
    // A hidden selection must not keep a dispatchable incident in the detail
    // panel while the operator is looking at a different queue.
    if (selectedId.value && !visibleRequests.value.some((item) => item.id === selectedId.value)) {
      selectedId.value = null;
    }
    void refreshRequests(next);
  }

  function dismissLatestAlert(): void {
    latestAlert.value = null;
  }

  function toggleSoundMuted(): void {
    soundMuted.value = !soundMuted.value;
  }

  async function testAlertSound(): Promise<boolean> {
    return playSosAlertSound("high", {
      muted: false,
      createContext: activeOverrides.createAudioContext
    });
  }

  watch(selectedId, (nextId) => {
    // A responder list is scoped to its SOS, not to the dispatch page as a whole. Do not
    // display or allow selecting the previous SOS's candidates while the next read is pending.
    nearestLoaded.value = false;
    nearestRequestId.value = null;
    nearestResponders.value = [];
    responderSearch.value = "";
    clearResponderSelection();
    dispatchFeedback.value = null;
    quickDispatchFeedback.value = null;
    void loadNearestResponders(nextId);
  });

  watch(
    () => auth.accessToken,
    (nextToken) => {
      if (nextToken && attachedClient) {
        attachedClient.updateToken(nextToken);
      }
    }
  );

  watch(adminLoginKey, (next) => {
    // A different JWT login (even for the same admin) cannot inherit an old
    // selection, socket, or pending dispatch. Revoke synchronously, then wait
    // until a same-tick profile + bearer replacement has both settled.
    resetState();
    const generation = sessionGeneration;
    if (next) queueMicrotask(() => {
      if (!disposed && generation === sessionGeneration && adminLoginKey.value === next) startMonitoring();
    });
  }, { immediate: true, flush: "sync" });
  onScopeDispose(() => { disposed = true; resetState(); });

  return {
    requests,
    visibleRequests,
    pendingCount,
    dispatchedCount,
    selectedId,
    selectedRequest,
    filterStatus,
    latestAlert,
    urgentReplacement,
    replacementByRequest,
    soundMuted,
    connected,
    loading,
    errorMessage,
    listLoaded,
    listFailed,
    listTruncated,
    queueVerified,
    nearestResponders,
    nearestRequestId,
    nearestLoading,
    nearestLoaded,
    nearestError,
    responderSearch,
    selectedResponderIds,
    selectedResponderNames,
    selectedResponderWarnings,
    dispatchSubmitting,
    dispatchFeedback,
    quickDispatchFeedback,
    proposalsByRequestId,
    selectedRequestProposals,
    canDispatchSelected,
    isAdminSession,
    startMonitoring,
    detachRealtime,
    resetState,
    refreshRequests,
    loadNearestResponders,
    setResponderSearch,
    toggleResponderSelection,
    selectAllNearestResponders,
    clearResponderSelection,
    dispatchSelectedResponders,
    redispatchNearest,
    handleIncomingPayload,
    selectRequest,
    setFilterStatus,
    dismissLatestAlert,
    dismissUrgentReplacement,
    toggleSoundMuted,
    testAlertSound
  };
});
