import { readFileSync } from "node:fs";
import { effectScope, ref, watch } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CancellationReason, Mission } from "@shared/index";
import { ApiError } from "../api/http";
import { advanceRescuerMission, cancelRescuerMission, listRescuerCancellationReasons, listRescuerMissions } from "../api/mission";
import { isActiveMission, useMissionDesk } from "./use-mission-desk";

vi.mock("../api/mission", () => ({
  advanceRescuerMission: vi.fn(), cancelRescuerMission: vi.fn(), listRescuerCancellationReasons: vi.fn(), listRescuerMissions: vi.fn()
}));
const requesterId = "a0000000-0000-4000-8000-000000000001";
const rescuerId = "a0000000-0000-4000-8000-000000000002";
const missionId = "a0000000-0000-4000-8000-000000000003";
const now = "2026-10-24T12:00:00.000Z";
const mission: Mission = { id: missionId, sosRequestId: requesterId, rescuerId, requesterId,
  status: "on_the_way", createdAt: now, updatedAt: now, cancelledBy: null, cancellationReasonId: null,
  cancellationCustomText: null, cancelledAt: null };
const reasons: CancellationReason[] = [
  { id: "a0000000-0000-4000-8000-000000000004", type: "rescuer", key: "physical_inability",
    label: "Unable", labelFa: "ناتوانی", isActive: true, requiresCustomText: false },
  { id: "a0000000-0000-4000-8000-000000000005", type: "rescuer", key: "other",
    label: "Other", labelFa: "سایر", isActive: true, requiresCustomText: true }
];
function bearer(sub: string, sessionId: string, nonce = 0): string {
  return `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ sub, sessionId, nonce }))}.signature`;
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (cause: unknown) => void;
  const promise = new Promise<T>((r, j) => { resolve = r; reject = j; });
  return { promise, resolve, reject };
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(listRescuerMissions).mockResolvedValue({ items: [mission], total: 1, totalPages: 1 });
  vi.mocked(listRescuerCancellationReasons).mockResolvedValue(reasons);
  vi.mocked(cancelRescuerMission).mockResolvedValue();
  vi.mocked(advanceRescuerMission).mockResolvedValue(mission);
});

describe("mission desk cancellation", () => {
  it("blocks status writes and cancellation during a refresh and after a failed read", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    await desk.load();
    expect(desk.canAdvance.value).toBe(true);
    const pending = deferred<{ items: Mission[]; total: number; totalPages: number }>();
    vi.mocked(listRescuerMissions).mockReturnValueOnce(pending.promise);
    const refresh = desk.load();
    expect(desk.canAdvance.value).toBe(false);
    await desk.showCancellation();
    expect(desk.cancellationOpen.value).toBe(false);
    await desk.advanceStatus();
    expect(advanceRescuerMission).not.toHaveBeenCalled();
    pending.reject(new TypeError("offline"));
    await refresh;
    expect(desk.error.value).toBeTruthy();
    expect(desk.canAdvance.value).toBe(false);
    await desk.showCancellation();
    expect(desk.cancellationOpen.value).toBe(false);
    await desk.load();
    expect(desk.canAdvance.value).toBe(true);
  });

  it("does not let an old list or a still-active snapshot override a terminal room event", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    await desk.load();
    const pending = deferred<{ items: Mission[]; total: number; totalPages: number }>();
    vi.mocked(listRescuerMissions).mockReturnValueOnce(pending.promise);
    const oldRead = desk.load();
    desk.markTerminalEvent(missionId);
    pending.resolve({ items: [mission], total: 1, totalPages: 1 });
    await oldRead;
    expect(desk.terminalHold.value).toBe(missionId);
    expect(desk.canAdvance.value).toBe(false);
    vi.mocked(listRescuerMissions).mockRejectedValueOnce(new TypeError("offline"));
    await desk.load();
    expect(desk.terminalHold.value).toBe(missionId);
    expect(desk.canAdvance.value).toBe(false);
    await desk.load(); // Even a still-active read cannot silently dismiss the terminal event.
    expect(desk.terminalHold.value).toBe(missionId);
    await desk.showCancellation();
    expect(desk.cancellationOpen.value).toBe(false);
    vi.mocked(listRescuerMissions).mockResolvedValueOnce({ items: [{ ...mission, status: "completed" }], total: 1, totalPages: 1 });
    await desk.load();
    expect(desk.terminalHold.value).toBeNull();
    expect(desk.activeMission.value).toBeNull();
  });

  it("replaces a pending room warning with the same mission's confirmed cancellation acknowledgement", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    await desk.load();
    await desk.showCancellation();
    desk.reasonId.value = reasons[0]!.id;
    const pending = deferred<void>();
    vi.mocked(cancelRescuerMission).mockReturnValueOnce(pending.promise);
    const saving = desk.confirmCancellation();
    desk.markTerminalEvent(missionId);
    expect(desk.terminalHold.value).toBe(missionId);
    pending.resolve();
    await saving;
    expect(desk.terminalHold.value).toBeNull();
    expect(desk.cancelledMissionId.value).toBe(missionId);
    expect(desk.activeMission.value).toBeNull();
  });

  it("renders the hidden more-action and explicit reason+confirmation in the accessible view", () => {
    const view = readFileSync(new URL("../views/_user/UserMissionView.vue", import.meta.url), "utf8") +
      readFileSync(new URL("../components/mission/MissionMapCards.vue", import.meta.url), "utf8");
    expect(view).toContain('<v-menu v-model="moreOpen" :close-on-back="!managedBack"');
    expect(view).toContain('location="top end"');
    expect(view).toContain('managedBack?: boolean;'); // V1 retains native Back by default.
    expect(view).toContain("قادر به ادامه نیستم");
    expect(view).toContain('v-radio-group v-if="desk.reasons.value.length && !desk.missionChanged.value"');
    expect(view).toContain('desk.selectedReason.value?.requiresCustomText');
    expect(view).toContain(':disabled="!desk.canCancel.value"');
    expect(view).toContain('desk.cancellationError.value');
    expect(view).toContain('v-if="desk.missionChanged.value"');
    expect(view).toContain('v-if="desk.reasons.value.length && !desk.missionChanged.value"');
  });

  it("only reloads the mission view for a matching JWT owner and session, with synchronous cleanup", () => {
    const view = readFileSync(new URL("../views/_user/UserMissionView.vue", import.meta.url), "utf8");
    expect(view).toContain("const missionSession = computed(() => {");
    expect(view).toContain("claims?.sub !== owner");
    expect(view).toContain('typeof claims.sessionId !== "string"');
    expect(view).toContain("return JSON.stringify([owner, claims.sessionId]);");
    expect(view).toContain("watch(missionSession, (next) => {\n  teamSharing.value = false;\n  legendOpen.value = false;\n  routeSaveWarning.value = null;\n  closeRoutes();\n  desk.reset();");
    expect(view).toContain("if (next) void desk.load()");
    expect(view).toMatch(/watch\(missionSession,[\s\S]*?\{ flush: "sync" \}\);/);
    expect(view).toContain("onMounted(() => { if (missionSession.value) void desk.load(); });");
  });

  it("never cancels without a reason or short Other explanation; sends only once while waiting", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    await desk.load();
    expect(isActiveMission(desk.activeMission.value!.status)).toBe(true);
    await desk.showCancellation();
    await desk.confirmCancellation();
    expect(cancelRescuerMission).not.toHaveBeenCalled();
    desk.reasonId.value = reasons[1]!.id;
    desk.customReason.value = "short";
    expect(desk.canCancel.value).toBe(false);
    desk.customReason.value = "I cannot continue safely.";
    const pending = deferred<void>();
    vi.mocked(cancelRescuerMission).mockReturnValueOnce(pending.promise);
    const saving = desk.confirmCancellation();
    expect(desk.cancelling.value).toBe(true);
    desk.dismissCancellation();
    expect(desk.cancellationOpen.value).toBe(true);
    await desk.confirmCancellation();
    expect(cancelRescuerMission).toHaveBeenCalledTimes(1);
    expect(cancelRescuerMission).toHaveBeenCalledWith("token", missionId, reasons[1]!.id, "I cannot continue safely.");
    pending.resolve();
    await saving;
    expect(desk.activeMission.value).toBeNull();
    expect(desk.cancelledMissionId.value).toBe(missionId);
  });

  it("keeps an accepted-status conflict visible rather than claiming the rescue stopped", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    await desk.load();
    await desk.showCancellation();
    desk.reasonId.value = reasons[0]!.id;
    vi.mocked(cancelRescuerMission).mockRejectedValueOnce(new ApiError(409, "MISSION_NOT_ACTIVE", "Changed"));
    await desk.confirmCancellation();
    expect(desk.activeMission.value?.status).toBe("on_the_way");
    expect(desk.canCancel.value).toBe(false);
    expect(desk.cancellationError.value).toContain("هیچ لغو تازه‌ای تأیید نشد");
  });

  it("does not repeat an ambiguously acknowledged cancellation until a verified server read", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    await desk.load();
    await desk.showCancellation();
    desk.reasonId.value = reasons[0]!.id;
    vi.mocked(cancelRescuerMission).mockRejectedValueOnce(new TypeError("Network response lost"));
    await desk.confirmCancellation();
    expect(desk.activeMission.value?.id).toBe(missionId); // Do not claim success without an ack.
    expect(desk.cancellationError.value).toContain("ممکن است درخواست در سرور ثبت شده باشد");
    expect(desk.cancellationNeedsRefresh.value).toBe(true);
    expect(desk.canCancel.value).toBe(false);
    desk.dismissCancellation();
    expect(desk.canAdvance.value).toBe(false); // Cannot advance a possibly cancelled mission either.
    await desk.showCancellation(); // Reopening cannot bypass verification.
    desk.reasonId.value = reasons[0]!.id;
    expect(desk.canCancel.value).toBe(false);
    vi.mocked(listRescuerMissions).mockRejectedValueOnce(new TypeError("Offline"));
    await desk.load();
    expect(desk.canCancel.value).toBe(false);
    await desk.load(); // Server confirms this mission is still active.
    expect(desk.cancellationNeedsRefresh.value).toBe(false);
    expect(desk.canCancel.value).toBe(true);
    desk.dismissCancellation();
    expect(desk.canAdvance.value).toBe(true);
    await desk.showCancellation();
    desk.reasonId.value = reasons[0]!.id;
    await desk.confirmCancellation();
    expect(cancelRescuerMission).toHaveBeenCalledTimes(2);
  });

  it("does not offer a second cancellation when refresh confirms the first was committed", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    await desk.load();
    await desk.showCancellation();
    desk.reasonId.value = reasons[0]!.id;
    vi.mocked(cancelRescuerMission).mockRejectedValueOnce(new TypeError("Response lost after commit"));
    await desk.confirmCancellation();
    vi.mocked(listRescuerMissions).mockResolvedValueOnce({ items: [{ ...mission, status: "cancelled_by_rescuer" }], total: 1, totalPages: 1 });
    await desk.load();
    expect(desk.activeMission.value).toBeNull();
    expect(desk.missionChanged.value).toBe(true);
    expect(desk.canCancel.value).toBe(false);
    await desk.confirmCancellation();
    expect(cancelRescuerMission).toHaveBeenCalledOnce();
  });

  it("unblocks a conflicted cancellation only after a successful same-mission refresh", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    await desk.load();
    await desk.showCancellation();
    desk.reasonId.value = reasons[0]!.id;
    vi.mocked(cancelRescuerMission).mockRejectedValueOnce(new ApiError(409, "MISSION_NOT_ACTIVE", "Changed"));
    await desk.confirmCancellation();
    expect(desk.canCancel.value).toBe(false);
    vi.mocked(listRescuerMissions).mockRejectedValueOnce(new TypeError("offline"));
    await desk.load();
    expect(desk.canCancel.value).toBe(false);
    expect(desk.cancellationError.value).toContain("تازه");
    await desk.load(); // server confirms the same mission remains active
    expect(desk.activeMission.value?.id).toBe(missionId);
    expect(desk.cancellationError.value).toBeNull();
    expect(desk.canCancel.value).toBe(true);
    await desk.confirmCancellation();
    expect(cancelRescuerMission).toHaveBeenCalledTimes(2);
    expect(desk.cancelledMissionId.value).toBe(missionId);
  });

  it("offers refresh inside a conflicted modal and does not bypass verification by reopening it", async () => {
    const view = readFileSync(new URL("../views/_user/UserMissionView.vue", import.meta.url), "utf8");
    expect(view).toContain('desk.cancellationNeedsRefresh.value');
    expect(view).toMatch(/desk\.cancellationNeedsRefresh\.value[\s\S]*?@click="desk\.load\(\)"/);
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    await desk.load();
    await desk.showCancellation();
    desk.reasonId.value = reasons[0]!.id;
    vi.mocked(cancelRescuerMission).mockRejectedValueOnce(new ApiError(409, "MISSION_NOT_ACTIVE", "Changed"));
    await desk.confirmCancellation();
    desk.dismissCancellation();
    await desk.showCancellation();
    desk.reasonId.value = reasons[0]!.id;
    expect(desk.cancellationNeedsRefresh.value).toBe(true);
    expect(desk.canCancel.value).toBe(false);
    await desk.load();
    expect(desk.cancellationNeedsRefresh.value).toBe(false);
    expect(desk.canCancel.value).toBe(true);
  });

  it("does not treat a list started during cancellation as post-conflict verification", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    await desk.load();
    await desk.showCancellation();
    desk.reasonId.value = reasons[0]!.id;
    const write = deferred<void>();
    vi.mocked(cancelRescuerMission).mockReturnValueOnce(write.promise);
    const saving = desk.confirmCancellation();
    const during = deferred<{ items: Mission[]; total: number; totalPages: number }>();
    vi.mocked(listRescuerMissions).mockReturnValueOnce(during.promise);
    const overlappingRead = desk.load();
    write.reject(new ApiError(409, "MISSION_NOT_ACTIVE", "Changed"));
    await saving;
    during.resolve({ items: [mission], total: 1, totalPages: 1 });
    await overlappingRead;
    expect(desk.canCancel.value).toBe(false);
    expect(desk.cancellationError.value).toContain("تازه");
    await desk.load();
    expect(desk.canCancel.value).toBe(true);
  });

  it("does not offer stale rescuer reasons or hide Retry after a reopened picker fails", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    await desk.load();
    await desk.showCancellation();
    expect(desk.reasons.value).toEqual(reasons);
    desk.dismissCancellation();
    vi.mocked(listRescuerCancellationReasons).mockRejectedValueOnce(new Error("offline"));
    const refresh = desk.showCancellation();
    expect(desk.reasons.value).toEqual([]);
    await refresh;
    expect(desk.cancellationError.value).toBeTruthy();
    expect(desk.reasons.value).toEqual([]); // View shows Retry only when reasons are empty.
    desk.reasonId.value = reasons[0]!.id;
    expect(desk.canCancel.value).toBe(false);
    await desk.confirmCancellation();
    expect(cancelRescuerMission).not.toHaveBeenCalled();
    await desk.showCancellation();
    expect(desk.reasons.value).toEqual(reasons);
  });

  it("cannot confirm a different mission that became active after opening the cancellation dialog", async () => {
    const nextMission = { ...mission, id: "a0000000-0000-4000-8000-000000000006" };
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    await desk.load();
    await desk.showCancellation();
    desk.reasonId.value = reasons[0]!.id;
    expect(desk.canCancel.value).toBe(true);
    vi.mocked(listRescuerMissions).mockResolvedValueOnce({ items: [nextMission], total: 1, totalPages: 1 });
    await desk.load();
    expect(desk.activeMission.value?.id).toBe(nextMission.id);
    expect(desk.missionChanged.value).toBe(true);
    expect(desk.canCancel.value).toBe(false);
    await desk.confirmCancellation();
    expect(cancelRescuerMission).not.toHaveBeenCalled();
    desk.dismissCancellation();
    await desk.showCancellation(); // New explicit decision for the new mission.
    desk.reasonId.value = reasons[0]!.id;
    await desk.confirmCancellation();
    expect(cancelRescuerMission).toHaveBeenCalledOnce();
    expect(cancelRescuerMission).toHaveBeenCalledWith("token", nextMission.id, reasons[0]!.id, undefined);
  });

  it("does not let a late cancellation acknowledgement claim the replacement mission was cancelled", async () => {
    const nextMission = { ...mission, id: "a0000000-0000-4000-8000-000000000006" };
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    await desk.load();
    await desk.showCancellation();
    desk.reasonId.value = reasons[0]!.id;
    const pending = deferred<void>();
    vi.mocked(cancelRescuerMission).mockReturnValueOnce(pending.promise);
    const saving = desk.confirmCancellation();
    vi.mocked(listRescuerMissions).mockResolvedValueOnce({ items: [nextMission], total: 1, totalPages: 1 });
    await desk.load();
    pending.resolve();
    await saving;
    expect(desk.activeMission.value?.id).toBe(nextMission.id);
    expect(desk.cancelledMissionId.value).toBeNull();
    expect(desk.missionChanged.value).toBe(true);
    expect(desk.cancellationOpen.value).toBe(true);
  });

  it("does not keep the prior cancellation banner above a verified replacement mission", async () => {
    const nextMission = { ...mission, id: "a0000000-0000-4000-8000-000000000006" };
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    await desk.load();
    await desk.showCancellation();
    desk.reasonId.value = reasons[0]!.id;
    await desk.confirmCancellation();
    expect(desk.cancelledMissionId.value).toBe(missionId);
    vi.mocked(listRescuerMissions).mockResolvedValueOnce({ items: [nextMission], total: 1, totalPages: 1 });
    await desk.load();
    expect(desk.activeMission.value?.id).toBe(nextMission.id);
    expect(desk.cancelledMissionId.value).toBeNull();
  });

  it("does not strand the list spinner when the cancellation dialog opens during a refresh", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    await desk.load();
    const slowList = deferred<{ items: Mission[]; total: number; totalPages: number }>();
    vi.mocked(listRescuerMissions).mockReturnValueOnce(slowList.promise);
    const refresh = desk.load();
    expect(desk.loading.value).toBe(true);
    await desk.showCancellation();
    expect(desk.cancellationOpen.value).toBe(false); // Wait for the status read first.
    slowList.resolve({ items: [mission], total: 1, totalPages: 1 });
    await refresh;
    expect(desk.loading.value).toBe(false);
    expect(desk.activeMission.value?.id).toBe(mission.id);
  });

  it("waits for a pending list before committing cancellation against the confirmed mission", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    await desk.load();
    await desk.showCancellation();
    desk.reasonId.value = reasons[0]!.id;
    const slowList = deferred<{ items: Mission[]; total: number; totalPages: number }>();
    vi.mocked(listRescuerMissions).mockReturnValueOnce(slowList.promise);
    const refresh = desk.load();
    expect(desk.canCancel.value).toBe(false);
    await desk.confirmCancellation();
    expect(cancelRescuerMission).not.toHaveBeenCalled();
    slowList.resolve({ items: [mission], total: 1, totalPages: 1 });
    await refresh;
    await desk.confirmCancellation();
    expect(desk.cancelledMissionId.value).toBe(missionId);
    expect(desk.activeMission.value).toBeNull();
    expect(desk.loading.value).toBe(false);
  });

  it("does not apply a previous panel's cancellation response after reset for the same account", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    await desk.load();
    await desk.showCancellation();
    desk.reasonId.value = reasons[0]!.id;
    const slowCancel = deferred<void>();
    vi.mocked(cancelRescuerMission).mockReturnValueOnce(slowCancel.promise);
    const saving = desk.confirmCancellation();
    desk.reset(); // e.g. the mission view unmounted and reopened for the same account
    await desk.load();
    expect(desk.activeMission.value?.id).toBe(missionId);
    slowCancel.resolve();
    await saving;
    expect(desk.activeMission.value?.id).toBe(missionId);
    expect(desk.cancelledMissionId.value).toBeNull();
    expect(desk.cancellationOpen.value).toBe(false);
    expect(desk.cancelling.value).toBe(false);
  });

  it("clears private missions and cancellation state immediately on token loss without an explicit reset", async () => {
    const token = ref<string | null>("token");
    const owner = ref<string | null>(rescuerId);
    const desk = useMissionDesk(token, owner);
    await desk.load();
    await desk.showCancellation();
    expect(desk.missions.value).toHaveLength(1);
    expect(desk.cancellationOpen.value).toBe(true);
    token.value = null;
    expect(desk.missions.value).toEqual([]);
    expect(desk.cancellationOpen.value).toBe(false);
    expect(desk.reasons.value).toEqual([]);
    expect(desk.loading.value).toBe(false);
  });

  it("does not carry old rows or a late reply into a new owner before the view's next tick", async () => {
    const token = ref<string | null>("token-a");
    const owner = ref<string | null>(rescuerId);
    const desk = useMissionDesk(token, owner);
    await desk.load();
    const pending = deferred<{ items: Mission[]; total: number; totalPages: number }>();
    vi.mocked(listRescuerMissions).mockReturnValueOnce(pending.promise);
    const oldRead = desk.load();
    expect(desk.loading.value).toBe(true);
    owner.value = requesterId;
    token.value = "token-b";
    expect(desk.missions.value).toEqual([]);
    expect(desk.loading.value).toBe(false);
    pending.resolve({ items: [mission], total: 1, totalPages: 1 });
    await oldRead;
    expect(desk.missions.value).toEqual([]);
  });

  it("keeps missions and an open reason panel through same-session bearer rotation", async () => {
    const token = ref<string | null>(bearer(rescuerId, "session-a"));
    const desk = useMissionDesk(token, ref(rescuerId));
    await desk.load();
    await desk.showCancellation();
    const pending = deferred<{ items: Mission[]; total: number; totalPages: number }>();
    vi.mocked(listRescuerMissions).mockReturnValueOnce(pending.promise);
    const refresh = desk.load();
    token.value = bearer(rescuerId, "session-a", 1);
    expect(desk.missions.value).toEqual([mission]);
    expect(desk.cancellationOpen.value).toBe(true);
    pending.resolve({ items: [mission], total: 1, totalPages: 1 });
    await refresh;
    expect(desk.loading.value).toBe(false);
    expect(desk.activeMission.value?.id).toBe(missionId);
  });

  it("clears on a new session for the same owner and rejects a mismatched bearer before reading", async () => {
    const token = ref<string | null>(bearer(rescuerId, "session-a"));
    const desk = useMissionDesk(token, ref(rescuerId));
    await desk.load();
    await desk.showCancellation();
    token.value = bearer(rescuerId, "session-b");
    expect(desk.missions.value).toEqual([]);
    expect(desk.cancellationOpen.value).toBe(false);
    await desk.load();
    expect(desk.missions.value).toEqual([mission]);
    token.value = bearer(requesterId, "session-c");
    expect(desk.missions.value).toEqual([]);
    expect(desk.canCancel.value).toBe(false);
    await desk.load();
    await desk.showCancellation();
    expect(listRescuerMissions).toHaveBeenCalledTimes(2);
    expect(listRescuerCancellationReasons).toHaveBeenCalledTimes(1);
  });

  it("does not send a mission read after session recovery changes to a different owner", async () => {
    const token = ref<string | null>(bearer(rescuerId, "session-a"));
    const recovery = deferred<void>();
    const desk = useMissionDesk(token, ref(rescuerId), () => recovery.promise);
    const loading = desk.load();
    token.value = bearer(requesterId, "session-b");
    expect(desk.loading.value).toBe(false);
    recovery.resolve();
    await loading;
    expect(listRescuerMissions).not.toHaveBeenCalled();
    expect(desk.missions.value).toEqual([]);
  });

  it("discards an in-flight cancellation after the token vanishes without explicit reset", async () => {
    const token = ref<string | null>(bearer(rescuerId, "session-a"));
    const desk = useMissionDesk(token, ref(rescuerId));
    await desk.load();
    await desk.showCancellation();
    desk.reasonId.value = reasons[0]!.id;
    const pending = deferred<void>();
    vi.mocked(cancelRescuerMission).mockReturnValueOnce(pending.promise);
    const saving = desk.confirmCancellation();
    token.value = null;
    expect(desk.missions.value).toEqual([]);
    expect(desk.cancelling.value).toBe(false);
    pending.resolve();
    await saving;
    expect(desk.cancelledMissionId.value).toBeNull();
    expect(desk.cancellationOpen.value).toBe(false);
  });

  it("drops a late mission list after sign-out or account switch", async () => {
    const token = ref<string | null>("token");
    const owner = ref<string | null>(rescuerId);
    const pending = deferred<{ items: Mission[]; total: number; totalPages: number }>();
    vi.mocked(listRescuerMissions).mockReturnValueOnce(pending.promise);
    const desk = useMissionDesk(token, owner);
    const fetching = desk.load();
    token.value = null;
    owner.value = requesterId;
    desk.reset();
    pending.resolve({ items: [mission], total: 1, totalPages: 1 });
    await fetching;
    expect(desk.missions.value).toEqual([]);
  });
});

describe("rescuer mission progression", () => {
  it("exposes an explicit accessible next-step control and error/refresh state without mounting the view", () => {
    const view = readFileSync(new URL("../components/mission/MissionStatusPanel.vue", import.meta.url), "utf8");
    const cards = readFileSync(new URL("../components/mission/MissionMapCards.vue", import.meta.url), "utf8");
    expect(cards).toContain('desk.nextStatus.value');
    expect(cards).toContain('desk.advanceStatus()');
    expect(cards).toContain(':loading="desk.progressing.value"');
    expect(cards).toContain(':disabled="!desk.canAdvance.value"');
    expect(cards).toContain('desk.progressError.value');
    expect(cards).toContain('role="alert"');
    expect(view).not.toContain('desk.progressError.value');
  });

  it("advances each server-confirmed step in order, exactly once per pending write, and completes the mission", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    vi.mocked(listRescuerMissions).mockResolvedValueOnce({ items: [{ ...mission, status: "pending" }], total: 1, totalPages: 1 });
    await desk.load();
    const expected = ["on_the_way", "arrived", "in_progress", "completed"] as const;
    for (const status of expected) {
      expect(desk.nextStatus.value).toBe(status);
      const pending = deferred<Mission>();
      vi.mocked(advanceRescuerMission).mockReturnValueOnce(pending.promise);
      const saving = desk.advanceStatus();
      expect(desk.progressing.value).toBe(true);
      expect(desk.canAdvance.value).toBe(false);
      await desk.advanceStatus();
      await desk.load(); // a stale read must not overwrite the committed response
      expect(advanceRescuerMission).toHaveBeenCalledTimes(expected.indexOf(status) + 1);
      expect(advanceRescuerMission).toHaveBeenLastCalledWith("token", missionId, status);
      pending.resolve({ ...mission, status });
      await saving;
      expect(desk.progressing.value).toBe(false);
      expect(desk.missions.value.find((item) => item.id === missionId)?.status).toBe(status);
    }
    expect(desk.activeMission.value).toBeNull();
    expect(desk.nextStatus.value).toBeNull();
    await desk.advanceStatus();
    expect(advanceRescuerMission).toHaveBeenCalledTimes(4);
  });

  it("blocks uncertain or conflicting writes until a fresh server read verifies the mission", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    await desk.load();
    vi.mocked(advanceRescuerMission).mockRejectedValueOnce(new ApiError(409, "INVALID_MISSION_TRANSITION", "Changed"));
    await desk.advanceStatus();
    expect(desk.activeMission.value?.status).toBe("on_the_way");
    expect(desk.canAdvance.value).toBe(false);
    expect(desk.progressError.value).toContain("تازه");
    await desk.advanceStatus();
    expect(advanceRescuerMission).toHaveBeenCalledTimes(1);
    vi.mocked(listRescuerMissions).mockResolvedValueOnce({ items: [{ ...mission, status: "arrived" }], total: 1, totalPages: 1 });
    await desk.load();
    expect(desk.progressError.value).toBeNull();
    expect(desk.nextStatus.value).toBe("in_progress");
    expect(desk.canAdvance.value).toBe(true);
  });

  it("waits out a refresh and discards a late acknowledgement after a new session or unmount reset", async () => {
    const token = ref<string | null>(bearer(rescuerId, "session-a"));
    const desk = useMissionDesk(token, ref(rescuerId));
    await desk.load();
    const slowList = deferred<{ items: Mission[]; total: number; totalPages: number }>();
    vi.mocked(listRescuerMissions).mockReturnValueOnce(slowList.promise);
    const reading = desk.load();
    await desk.advanceStatus();
    expect(advanceRescuerMission).not.toHaveBeenCalled();
    slowList.resolve({ items: [mission], total: 1, totalPages: 1 });
    await reading;
    const slowWrite = deferred<Mission>();
    vi.mocked(advanceRescuerMission).mockReturnValueOnce(slowWrite.promise);
    const saving = desk.advanceStatus();
    slowWrite.resolve({ ...mission, status: "arrived" });
    await saving;
    expect(desk.activeMission.value?.status).toBe("arrived");
    const deferredWrite = deferred<Mission>();
    vi.mocked(advanceRescuerMission).mockReturnValueOnce(deferredWrite.promise);
    const late = desk.advanceStatus();
    token.value = bearer(rescuerId, "session-b");
    expect(desk.missions.value).toEqual([]);
    deferredWrite.resolve({ ...mission, status: "in_progress" });
    await late;
    expect(desk.missions.value).toEqual([]);
    expect(desk.progressing.value).toBe(false);
  });

  it("does not advance while cancellation is open, or open cancellation during a progression write", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    await desk.load();
    await desk.showCancellation();
    expect(desk.canAdvance.value).toBe(false);
    await desk.advanceStatus();
    expect(advanceRescuerMission).not.toHaveBeenCalled();
    desk.dismissCancellation();
    const pending = deferred<Mission>();
    vi.mocked(advanceRescuerMission).mockReturnValueOnce(pending.promise);
    const saving = desk.advanceStatus();
    await desk.showCancellation();
    expect(desk.cancellationOpen.value).toBe(false);
    pending.resolve({ ...mission, status: "arrived" });
    await saving;
  });
});

describe("mission progression uncertainty", () => {
  it("keeps a possibly committed network failure blocked through a failed refresh and clears it only after a verified read", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    await desk.load();
    vi.mocked(advanceRescuerMission).mockRejectedValueOnce(new TypeError("Network unavailable"));
    await desk.advanceStatus();
    expect(desk.canAdvance.value).toBe(false);
    expect(desk.progressError.value).toContain("تازه");
    vi.mocked(listRescuerMissions).mockRejectedValueOnce(new Error("Offline"));
    await desk.load();
    expect(desk.canAdvance.value).toBe(false);
    vi.mocked(listRescuerMissions).mockResolvedValueOnce({ items: [{ ...mission, status: "completed" }], total: 1, totalPages: 1 });
    await desk.load();
    expect(desk.progressError.value).toBeNull();
    expect(desk.canAdvance.value).toBe(false);
    expect(desk.activeMission.value).toBeNull();
  });

  it("keeps completion visible until a verified new assignment and discards a late response after reset", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId));
    await desk.load();
    vi.mocked(advanceRescuerMission).mockResolvedValueOnce({ ...mission, status: "arrived" });
    await desk.advanceStatus();
    vi.mocked(advanceRescuerMission).mockResolvedValueOnce({ ...mission, status: "in_progress" });
    await desk.advanceStatus();
    vi.mocked(advanceRescuerMission).mockResolvedValueOnce({ ...mission, status: "completed" });
    await desk.advanceStatus();
    expect(desk.completedMissionId.value).toBe(missionId);
    const other = { ...mission, id: "a0000000-0000-4000-8000-000000000006", status: "pending" as const };
    vi.mocked(listRescuerMissions).mockResolvedValueOnce({ items: [other], total: 1, totalPages: 1 });
    await desk.load();
    expect(desk.completedMissionId.value).toBeNull();
    const pending = deferred<Mission>();
    vi.mocked(advanceRescuerMission).mockReturnValueOnce(pending.promise);
    const saving = desk.advanceStatus();
    desk.reset();
    pending.resolve({ ...other, status: "on_the_way" });
    await saving;
    expect(desk.missions.value).toEqual([]);
    expect(desk.completedMissionId.value).toBeNull();
  });
});


describe("mission cancellation reason read ownership", () => {
  it("coalesces pending opens without clearing draft state or extending the read", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId)); await desk.load();
    const pending = deferred<CancellationReason[]>(); vi.mocked(listRescuerCancellationReasons).mockReturnValueOnce(pending.promise);
    const first = desk.showCancellation(); desk.customReason.value = "draft";
    expect(desk.showCancellation()).toBe(first); expect(desk.customReason.value).toBe("draft");
    await Promise.resolve(); expect(listRescuerCancellationReasons).toHaveBeenCalledOnce();
    expect(desk.reasonLoading.value).toBe(true); expect(desk.canCancel.value).toBe(false);
    pending.resolve(reasons); await first; expect(desk.reasons.value).toEqual(reasons); expect(desk.reasonLoading.value).toBe(false);
  });

  it("suppresses queued setup after dismissal and aborts an in-flight read without adopting a late result", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId)); await desk.load();
    const queued = desk.showCancellation(); desk.dismissCancellation(); await queued;
    expect(listRescuerCancellationReasons).not.toHaveBeenCalled();
    const pending = deferred<CancellationReason[]>(); vi.mocked(listRescuerCancellationReasons).mockReturnValueOnce(pending.promise);
    const old = desk.showCancellation(); await Promise.resolve();
    const signal = vi.mocked(listRescuerCancellationReasons).mock.calls[0]![1]!;
    desk.dismissCancellation(); expect(signal.aborted).toBe(true); expect(desk.reasonLoading.value).toBe(false);
    await desk.showCancellation(); pending.resolve([]); await old;
    expect(desk.reasons.value).toEqual(reasons); expect(desk.reasonLoading.value).toBe(false); expect(desk.cancellationError.value).toBeNull();
  });

  it("keeps retry explicit after a reason failure without writing or unlocking submit", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId)); await desk.load();
    vi.mocked(listRescuerCancellationReasons).mockRejectedValueOnce(new Error("MISSION_INFORMATION_UNAVAILABLE"));
    await desk.showCancellation(); expect(desk.reasonLoading.value).toBe(false); expect(desk.cancellationError.value).toBeTruthy();
    desk.reasonId.value = reasons[0]!.id; await desk.confirmCancellation(); expect(cancelRescuerMission).not.toHaveBeenCalled();
    await desk.showCancellation(); expect(desk.reasonId.value).toBe(""); expect(desk.canCancel.value).toBe(false);
    desk.reasonId.value = reasons[0]!.id; expect(desk.canCancel.value).toBe(true);
  });

  for (const change of ["replacement", "terminal", "relogin"] as const) it(`withdraws a pending reason read on ${change}`, async () => {
    const token = ref<string | null>(bearer(rescuerId, "one")); const desk = useMissionDesk(token, ref(rescuerId)); await desk.load();
    const pending = deferred<CancellationReason[]>(); vi.mocked(listRescuerCancellationReasons).mockReturnValueOnce(pending.promise);
    const old = desk.showCancellation(); await Promise.resolve(); const signal = vi.mocked(listRescuerCancellationReasons).mock.calls[0]![1]!;
    if (change === "replacement") { desk.missions.value = [{ ...mission, id: requesterId }]; expect(desk.missionChanged.value).toBe(true); }
    else if (change === "terminal") desk.markTerminalEvent(missionId);
    else token.value = bearer(rescuerId, "two");
    expect(signal.aborted).toBe(true); expect(desk.reasonLoading.value).toBe(false);
    pending.resolve(reasons); await old; expect(desk.reasons.value).toEqual([]); expect(desk.canCancel.value).toBe(false);
  });

  it("keeps a same-login bearer rotation continuous", async () => {
    const token = ref<string | null>(bearer(rescuerId, "one")); const desk = useMissionDesk(token, ref(rescuerId)); await desk.load();
    const pending = deferred<CancellationReason[]>(); vi.mocked(listRescuerCancellationReasons).mockReturnValueOnce(pending.promise);
    const task = desk.showCancellation(); await Promise.resolve(); const signal = vi.mocked(listRescuerCancellationReasons).mock.calls[0]![1]!;
    token.value = bearer(rescuerId, "one", 2); expect(signal.aborted).toBe(false); pending.resolve(reasons); await task;
    expect(desk.reasons.value).toEqual(reasons);
  });

  it("fences synchronous setup reset and never invokes an obsolete adapter", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId)); await desk.load();
    const stop = watch(desk.cancellationOpen, open => { if (open) desk.reset(); }, { flush: "sync" });
    try { await desk.showCancellation(); expect(listRescuerCancellationReasons).not.toHaveBeenCalled();
      expect(desk.cancellationOpen.value).toBe(false); expect(desk.reasonLoading.value).toBe(false);
    } finally { stop(); }
  });

  it("does not overwrite a newer dialog draft opened synchronously during setup", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId)); await desk.load(); let replaced = false;
    const stop = watch(desk.cancellationOpen, open => {
      if (!open || replaced) return;
      replaced = true; desk.reset(); desk.missions.value = [mission]; void desk.showCancellation(); desk.customReason.value = "new draft";
    }, { flush: "sync" });
    try {
      await desk.showCancellation(); await Promise.resolve();
      expect(desk.customReason.value).toBe("new draft"); expect(listRescuerCancellationReasons).toHaveBeenCalledOnce();
    } finally { stop(); desk.reset(); }
  });

  it("releases queued ownership when a framework model closes before adapter setup", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId)); await desk.load();
    const queued = desk.showCancellation(); desk.cancellationOpen.value = false; await queued;
    expect(desk.reasonLoading.value).toBe(false); expect(listRescuerCancellationReasons).not.toHaveBeenCalled();
    await desk.showCancellation(); expect(desk.reasons.value).toEqual(reasons);
  });

  it("aborts on scope disposal and rejects retained read and mutation entry points", async () => {
    const scope = effectScope(); const desk = scope.run(() => useMissionDesk(ref("token"), ref(rescuerId)))!; await desk.load();
    const pending = deferred<CancellationReason[]>(); vi.mocked(listRescuerCancellationReasons).mockReturnValueOnce(pending.promise);
    const task = desk.showCancellation(); await Promise.resolve(); const signal = vi.mocked(listRescuerCancellationReasons).mock.calls[0]![1]!;
    scope.stop(); expect(signal.aborted).toBe(true); pending.resolve(reasons); await task;
    await desk.load(); await desk.showCancellation(); await desk.advanceStatus(); await desk.confirmCancellation();
    expect(desk.missions.value).toEqual([]); expect(desk.reasons.value).toEqual([]); expect(desk.cancellationOpen.value).toBe(false);
    expect(listRescuerMissions).toHaveBeenCalledOnce(); expect(listRescuerCancellationReasons).toHaveBeenCalledOnce();
    expect(advanceRescuerMission).not.toHaveBeenCalled(); expect(cancelRescuerMission).not.toHaveBeenCalled();
  });
});


describe("mission desk bounded list ownership", () => {
  afterEach(() => { vi.useRealTimers(); });

  it("coalesces calls through the exact whole-read deadline and only a fresh success unlocks writes", async () => {
    vi.useFakeTimers(); const desk = useMissionDesk(ref("token"), ref(rescuerId)); await desk.load();
    const pending = deferred<{ items: Mission[]; total: number; totalPages: number }>();
    vi.mocked(listRescuerMissions).mockReturnValueOnce(pending.promise);
    const first = desk.load(); expect(desk.load()).toBe(first);
    await vi.advanceTimersByTimeAsync(0); const signal = vi.mocked(listRescuerMissions).mock.calls[1]![2]!;
    await vi.advanceTimersByTimeAsync(11_999); expect(desk.loading.value).toBe(true); expect(signal.aborted).toBe(false);
    expect(desk.load()).toBe(first); expect(listRescuerMissions).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1); await first;
    expect(signal.aborted).toBe(true); expect(desk.loading.value).toBe(false); expect(desk.error.value).toBeTruthy();
    expect(desk.activeMission.value?.id).toBe(missionId); expect(desk.canAdvance.value).toBe(false);
    await desk.advanceStatus(); await desk.showCancellation(); expect(advanceRescuerMission).not.toHaveBeenCalled();
    pending.resolve({ items: [], total: 0, totalPages: 0 }); await vi.advanceTimersByTimeAsync(0);
    expect(desk.activeMission.value?.id).toBe(missionId); expect(desk.error.value).toBeTruthy();
    await desk.load(); expect(desk.error.value).toBeNull(); expect(desk.canAdvance.value).toBe(true); expect(vi.getTimerCount()).toBe(0);
  });

  it("includes held session recovery in the budget and suppresses its obsolete HTTP continuation", async () => {
    vi.useFakeTimers(); const recovery = deferred<void>(); const ensure = vi.fn().mockReturnValueOnce(recovery.promise).mockResolvedValue(undefined);
    const desk = useMissionDesk(ref("token"), ref(rescuerId), ensure);
    const first = desk.load(); await vi.advanceTimersByTimeAsync(12_000); await first;
    expect(listRescuerMissions).not.toHaveBeenCalled(); expect(desk.loading.value).toBe(false); expect(desk.error.value).toBeTruthy();
    await desk.load(); recovery.resolve(); await vi.advanceTimersByTimeAsync(0);
    expect(listRescuerMissions).toHaveBeenCalledOnce(); expect(ensure).toHaveBeenCalledTimes(2); expect(desk.error.value).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  for (const change of ["reset", "terminal", "relogin", "disposal"] as const) it(`settles ignored-abort reads immediately after ${change}`, async () => {
    vi.useFakeTimers(); const token = ref<string | null>(bearer(rescuerId, "one")), scope = effectScope();
    const desk = scope.run(() => useMissionDesk(token, ref(rescuerId)))!; await desk.load();
    const pending = deferred<{ items: Mission[]; total: number; totalPages: number }>();
    vi.mocked(listRescuerMissions).mockReturnValueOnce(pending.promise);
    const old = desk.load(); await vi.advanceTimersByTimeAsync(0); const signal = vi.mocked(listRescuerMissions).mock.calls[1]![2]!;
    if (change === "reset") desk.reset();
    else if (change === "terminal") desk.markTerminalEvent(missionId);
    else if (change === "relogin") token.value = bearer(rescuerId, "two");
    else scope.stop();
    await old; expect(signal.aborted).toBe(true); expect(desk.loading.value).toBe(false); expect(vi.getTimerCount()).toBe(0);
    pending.resolve({ items: [mission], total: 1, totalPages: 1 }); await vi.advanceTimersByTimeAsync(0);
    if (change === "terminal") { expect(desk.terminalHold.value).toBe(missionId); expect(desk.canAdvance.value).toBe(false); }
    else expect(desk.missions.value).toEqual([]);
    expect(desk.error.value).toBeNull(); scope.stop();
  });

  it("keeps one read through same-login bearer rotation", async () => {
    const token = ref<string | null>(bearer(rescuerId, "one")); const desk = useMissionDesk(token, ref(rescuerId));
    const pending = deferred<{ items: Mission[]; total: number; totalPages: number }>(); vi.mocked(listRescuerMissions).mockReturnValueOnce(pending.promise);
    const old = desk.load(); await Promise.resolve(); await Promise.resolve();
    const signal = vi.mocked(listRescuerMissions).mock.calls[0]![2]!; token.value = bearer(rescuerId, "one", 2);
    expect(desk.load()).toBe(old); expect(signal.aborted).toBe(false);
    pending.resolve({ items: [mission], total: 1, totalPages: 1 }); await old; expect(desk.activeMission.value?.id).toBe(missionId);
  });

  it("fences a queued loading reset/reopen and preserves only the newer pending owner", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId)); let replaced = false, newer!: Promise<void>;
    const stop = watch(desk.loading, loading => { if (loading && !replaced) { replaced = true; desk.reset(); newer = desk.load(); } }, { flush: "sync" });
    try { const old = desk.load(); await old; await newer; expect(listRescuerMissions).toHaveBeenCalledOnce(); expect(desk.activeMission.value?.id).toBe(missionId); expect(desk.loading.value).toBe(false); }
    finally { stop(); desk.reset(); }
  });

  it("does not publish the rest of an old result after a synchronous session reset", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId)); let replaced = false;
    const stop = watch(desk.missions, rows => {
      if (!rows.length || replaced) return; replaced = true; desk.reset();
      desk.progressError.value = "new owner progress warning"; desk.error.value = "new owner list warning";
    }, { flush: "sync" });
    try {
      await desk.load(); expect(desk.missions.value).toEqual([]); expect(desk.loading.value).toBe(false);
      expect(desk.progressError.value).toBe("new owner progress warning"); expect(desk.error.value).toBe("new owner list warning");
      await desk.load(); expect(desk.error.value).toBeNull(); expect(desk.progressError.value).toBeNull();
    } finally { stop(); desk.reset(); }
  });

  for (const action of ["progress", "cancel"] as const) it(`keeps uncertain ${action} locked across a list deadline until fresh verification`, async () => {
    vi.useFakeTimers(); const desk = useMissionDesk(ref("token"), ref(rescuerId)); await desk.load();
    if (action === "progress") { vi.mocked(advanceRescuerMission).mockRejectedValueOnce(new TypeError("lost response")); await desk.advanceStatus(); }
    else { await desk.showCancellation(); desk.reasonId.value = reasons[0]!.id; vi.mocked(cancelRescuerMission).mockRejectedValueOnce(new TypeError("lost response")); await desk.confirmCancellation(); }
    const pending = deferred<{ items: Mission[]; total: number; totalPages: number }>(); vi.mocked(listRescuerMissions).mockReturnValueOnce(pending.promise);
    const read = desk.load(); await vi.advanceTimersByTimeAsync(12_000); await read;
    expect(desk.error.value).toBeTruthy(); expect(desk.canAdvance.value).toBe(false); expect(desk.canCancel.value).toBe(false);
    if (action === "progress") expect(desk.progressError.value).toBeTruthy();
    else expect(desk.cancellationNeedsRefresh.value).toBe(true);
    await desk.advanceStatus(); await desk.confirmCancellation();
    expect(action === "progress" ? advanceRescuerMission : cancelRescuerMission).toHaveBeenCalledOnce();
    await desk.load(); expect(desk.error.value).toBeNull();
    expect(action === "progress" ? desk.canAdvance.value : desk.canCancel.value).toBe(true);
    pending.resolve({ items: [], total: 0, totalPages: 0 }); await vi.advanceTimersByTimeAsync(0);
    expect(desk.activeMission.value?.id).toBe(missionId); expect(vi.getTimerCount()).toBe(0);
  });

  it("does not coalesce post-conflict verification with a read reentered synchronously during invalidation", async () => {
    const desk = useMissionDesk(ref("token"), ref(rescuerId)); await desk.load(); await desk.showCancellation(); desk.reasonId.value = reasons[0]!.id;
    const write = deferred<void>(); vi.mocked(cancelRescuerMission).mockReturnValueOnce(write.promise);
    const saving = desk.confirmCancellation(), during = deferred<{ items: Mission[]; total: number; totalPages: number }>();
    vi.mocked(listRescuerMissions).mockReturnValueOnce(during.promise);
    const old = desk.load(); await Promise.resolve(); await Promise.resolve();
    const nested = deferred<{ items: Mission[]; total: number; totalPages: number }>(); vi.mocked(listRescuerMissions).mockReturnValueOnce(nested.promise);
    let reentered!: Promise<void>, entered = false;
    const stop = watch(desk.loading, loading => { if (!loading && !entered) { entered = true; reentered = desk.load(); } }, { flush: "sync" });
    try {
      write.reject(new ApiError(409, "MISSION_NOT_ACTIVE", "Changed")); await saving; await old;
      const postConflict = desk.load(); expect(postConflict).not.toBe(reentered); await postConflict;
      expect(desk.canCancel.value).toBe(true); expect(listRescuerMissions).toHaveBeenCalledTimes(4);
    } finally { stop(); desk.reset(); during.resolve({ items: [], total: 0, totalPages: 0 }); nested.resolve({ items: [], total: 0, totalPages: 0 }); }
  });

  it("starts fresh post-conflict verification instead of joining an ignored-abort read from a pending cancellation", async () => {
    vi.useFakeTimers(); const desk = useMissionDesk(ref("token"), ref(rescuerId)); await desk.load(); await desk.showCancellation(); desk.reasonId.value = reasons[0]!.id;
    const write = deferred<void>(); vi.mocked(cancelRescuerMission).mockReturnValueOnce(write.promise);
    const saving = desk.confirmCancellation(), pending = deferred<{ items: Mission[]; total: number; totalPages: number }>();
    vi.mocked(listRescuerMissions).mockReturnValueOnce(pending.promise);
    const old = desk.load(); await vi.advanceTimersByTimeAsync(0); const signal = vi.mocked(listRescuerMissions).mock.calls[1]![2]!;
    write.reject(new ApiError(409, "MISSION_NOT_ACTIVE", "Changed")); await saving; await old;
    expect(signal.aborted).toBe(true); expect(desk.cancellationNeedsRefresh.value).toBe(true);
    await desk.load(); expect(listRescuerMissions).toHaveBeenCalledTimes(3); expect(desk.canCancel.value).toBe(true);
    pending.resolve({ items: [], total: 0, totalPages: 0 }); await vi.advanceTimersByTimeAsync(0);
    expect(desk.activeMission.value?.id).toBe(missionId); expect(cancelRescuerMission).toHaveBeenCalledOnce(); expect(vi.getTimerCount()).toBe(0);
  });
});
