import { effectScope, ref, watch } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mission, UserSyncResponse } from "@shared/index";
import type { RealtimeClient } from "@/services/socket";
import { MISSION_LOCATION_PUBLISH_EVENT, MISSION_STATUS_UPDATED_EVENT, MISSION_SUBSCRIBE_EVENT } from "@/services/socket-events";
import { MISSION_ASSIGNMENT_DEADLINE_MS, useRescuerMissionAutoShare } from "./use-rescuer-mission-auto-share";

const rescuerId = "70000000-0000-4000-8000-000000000003";
const missionId = "70000000-0000-4000-8000-000000000001";
const active = { id: missionId, rescuerId, requesterId: "70000000-0000-4000-8000-000000000002",
  status: "pending" } as Mission;
const bearer = (sessionId: string) => `x.${btoa(JSON.stringify({ sub: rescuerId, role: "user", deviceId: "device-1", sessionId }))}.x`;
const page = (items: Mission[]) => ({ items, total: items.length, totalPages: items.length ? 1 : 0 });
function fakeSocket() {
  const listeners = new Map<string, (...args: unknown[]) => void>();
  const emitted: string[] = [];
  const socket = { connected: true,
    on: vi.fn((event: string, callback: (...args: unknown[]) => void) => { listeners.set(event, callback); }),
    timeout: vi.fn(() => ({ emit: (event: string, _body: unknown, ack: (err: Error | null, reply: { ok: boolean }) => void) => {
      emitted.push(event); ack(null, { ok: true });
    } }))
  };
  const close = vi.fn();
  const client = { socket, close, connect: vi.fn(), updateToken: vi.fn() } as unknown as RealtimeClient;
  return { socket, listeners, emitted, close, client };
}

describe("app-owned rescuer mission location sharing", () => {
  it("starts automatically after server assignment and room acknowledgement, across page changes, and stops after termination", async () => {
    const session = fakeSocket();
    const watchPosition = vi.fn(() => vi.fn());
    const list = vi.fn(async () => page([active]));
    const scope = effectScope();
    const manager = scope.run(() => useRescuerMissionAutoShare(ref(bearer("login-a")), ref(rescuerId), undefined,
      { list, live: { openSocket: async () => session.client, watchPosition } }))!;
    try {
      await vi.waitFor(() => expect(watchPosition).toHaveBeenCalledOnce());
      expect(manager.mission.value?.id).toBe(missionId);
      expect(manager.live.sharing.value).toBe(true);
      expect(session.emitted).toContain(MISSION_SUBSCRIBE_EVENT);
      // This store is not owned by UserMissionView: no page navigation can unmount it.
      list.mockResolvedValue(page([{ ...active, status: "completed" }]));
      await manager.refresh();
      expect(manager.mission.value).toBeNull();
      expect(manager.live.sharing.value).toBe(false);
      expect(watchPosition.mock.results[0]?.value).toHaveBeenCalledOnce();
    } finally { scope.stop(); }
  });

  it("stops at once when the server rejects a terminal assignment and never republishes an old fix", async () => {
    const session = fakeSocket();
    let onFix!: (fix: { lat: number; lon: number }) => void;
    const clear = vi.fn();
    const list = vi.fn().mockResolvedValueOnce(page([active])).mockResolvedValue(page([]));
    session.socket.timeout.mockImplementation(() => ({ emit: (event: string, _body: unknown,
      ack: (error: Error | null, result: { ok: boolean; code?: string }) => void) => {
      session.emitted.push(event);
      ack(null, event === MISSION_SUBSCRIBE_EVENT ? { ok: true } : { ok: false, code: "MISSION_UNAVAILABLE" });
    } }));
    const scope = effectScope();
    const manager = scope.run(() => useRescuerMissionAutoShare(ref(bearer("login-a")), ref(rescuerId), undefined,
      { list, live: { openSocket: async () => session.client,
        watchPosition: (fix) => { onFix = fix; return clear; } } }))!;
    try {
      await vi.waitFor(() => expect(manager.live.sharing.value).toBe(true));
      onFix({ lat: 35.7, lon: 51.4 });
      expect(manager.mission.value).toBeNull();
      expect(clear).toHaveBeenCalledOnce();
      onFix({ lat: 35.8, lon: 51.5 });
      expect(session.emitted.filter((event) => event === MISSION_LOCATION_PUBLISH_EVENT)).toHaveLength(1);
      await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2));
      expect(manager.live.sharing.value).toBe(false);
    } finally { scope.stop(); }
  });

  it("never publishes while the assignment list is unverified or after a session switch", async () => {
    let resolve!: (value: ReturnType<typeof page>) => void;
    const pending = new Promise<ReturnType<typeof page>>((done) => { resolve = done; });
    const list = vi.fn().mockReturnValueOnce(pending).mockResolvedValue(page([]));
    const token = ref(bearer("login-a"));
    const scope = effectScope();
    const socket = fakeSocket();
    const watchPosition = vi.fn(() => vi.fn());
    const manager = scope.run(() => useRescuerMissionAutoShare(token, ref(rescuerId), undefined,
      { list, live: { openSocket: async () => socket.client, watchPosition } }))!;
    try {
      expect(manager.mission.value).toBeNull();
      await vi.waitFor(() => expect(list).toHaveBeenCalledOnce());
      token.value = bearer("login-b");
      resolve(page([active])); // Old session must never acquire GPS or join the room.
      await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2));
      await Promise.resolve();
      expect(manager.mission.value).toBeNull();
      expect(watchPosition).not.toHaveBeenCalled();
      expect(socket.emitted).not.toContain(MISSION_SUBSCRIBE_EVENT);
    } finally { scope.stop(); }
  });

  it("pauses on disconnect and resumes only after missed-status verification", async () => {
    const session = fakeSocket();
    let resolveSync!: (value: UserSyncResponse) => void;
    const snapshot = new Promise<UserSyncResponse>((done) => { resolveSync = done; });
    const watchPosition = vi.fn(() => vi.fn());
    const scope = effectScope();
    const manager = scope.run(() => useRescuerMissionAutoShare(ref(bearer("login-a")), ref(rescuerId), undefined,
      { list: async () => page([active]), live: { openSocket: async () => session.client,
        readSync: () => snapshot, watchPosition } }))!;
    try {
      await vi.waitFor(() => expect(watchPosition).toHaveBeenCalledOnce());
      session.socket.connected = false;
      session.listeners.get("disconnect")?.("transport close");
      expect(manager.live.sharing.value).toBe(false);
      session.socket.connected = true;
      session.listeners.get("connect")?.();
      expect(watchPosition).toHaveBeenCalledTimes(1);
      resolveSync({ missions: [{ ...active }] } as UserSyncResponse);
      await vi.waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(2));
      expect(manager.live.sharing.value).toBe(true);
    } finally { scope.stop(); }
  });

  it("shows a denied GPS watch without silently claiming sharing and can retry after device permission changes", async () => {
    const session = fakeSocket();
    const cleanup = vi.fn();
    const watchPosition = vi.fn()
      .mockImplementationOnce((_onFix, onError: (denied: boolean) => void) => { onError(true); return cleanup; })
      .mockImplementationOnce(() => cleanup);
    const scope = effectScope();
    const manager = scope.run(() => useRescuerMissionAutoShare(ref(bearer("login-a")), ref(rescuerId), undefined,
      { list: async () => page([active]), live: { openSocket: async () => session.client, watchPosition } }))!;
    try {
      await vi.waitFor(() => expect(manager.live.error.value).toContain("اجازه"));
      expect(manager.live.sharing.value).toBe(false);
      expect(cleanup).toHaveBeenCalledOnce();
      manager.retry(); // Retry is not a switch to disable required mission sharing.
      expect(watchPosition).toHaveBeenCalledTimes(2);
      expect(manager.live.sharing.value).toBe(true);
    } finally { scope.stop(); }
  });

  it("keeps the automatic GPS watch out of other roles' optional room sharing", async () => {
    const session = fakeSocket();
    const token = ref(bearer("login-a"));
    const scope = effectScope();
    const manager = scope.run(() => useRescuerMissionAutoShare(token, ref(rescuerId), undefined,
      { list: async () => page([]), live: { openSocket: async () => session.client } }))!;
    try {
      await manager.refresh();
      expect(manager.mission.value).toBeNull();
      expect(session.emitted).not.toContain(MISSION_LOCATION_PUBLISH_EVENT);
    } finally { scope.stop(); }
  });
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
function assignmentList() { return vi.fn(async (_token: string, _page = 1, _signal?: AbortSignal) => page([active])); }
async function settleAssignment() { for (let i = 0; i < 20; i++) await Promise.resolve(); }
function mountBounded(list = assignmentList(), ensureSession?: () => Promise<unknown>) {
  const scope = effectScope(), session = fakeSocket(), token = ref(bearer("login-a"));
  const clear = vi.fn(), fixes: ((fix: { lat: number; lon: number }) => void)[] = [];
  const watchPosition = vi.fn((onFix: typeof fixes[number]) => { fixes.push(onFix); return clear; });
  const manager = scope.run(() => useRescuerMissionAutoShare(token, ref(rescuerId), ensureSession,
    { list, live: { openSocket: async () => session.client, watchPosition } }))!;
  return { scope, manager, token, list, session, watchPosition, clear, fixes };
}
describe("bounded app-owned assignment verification", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-06T12:00:00Z")); });
  afterEach(() => { vi.useRealTimers(); });
  it("ends a cold held read at its deadline without acquiring GPS or admitting its late reply", async () => {
    const held = deferred<ReturnType<typeof page>>(), s = mountBounded(assignmentList().mockReturnValueOnce(held.promise));
    try {
      await settleAssignment(); const signal = s.list.mock.lastCall![2]!;
      await vi.advanceTimersByTimeAsync(MISSION_ASSIGNMENT_DEADLINE_MS);
      expect(s.manager.refreshing.value).toBe(false); expect(s.manager.verified.value).toBe(false);
      expect(s.manager.error.value).toContain("تأیید نشد"); expect(signal.aborted).toBe(true);
      held.resolve(page([active])); await settleAssignment();
      expect(s.manager.mission.value).toBeNull(); expect(s.watchPosition).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
    expect(vi.getTimerCount()).toBe(0);
  });
  it("coalesces refresh/retry calls without extending the exact stop deadline for an existing publisher", async () => {
    const s = mountBounded(), held = deferred<ReturnType<typeof page>>();
    try {
      await settleAssignment(); expect(s.manager.live.sharing.value).toBe(true);
      s.fixes[0]!({ lat: 35.7, lon: 51.4 });
      s.list.mockReturnValueOnce(held.promise); const pending = s.manager.refresh(); await settleAssignment();
      const signal = s.list.mock.lastCall![2]!;
      expect(s.manager.refresh()).toBe(pending); s.manager.retry();
      await vi.advanceTimersByTimeAsync(MISSION_ASSIGNMENT_DEADLINE_MS - 1);
      expect(s.manager.refresh()).toBe(pending); s.manager.retry();
      expect(s.manager.verified.value).toBe(true); expect(s.manager.live.sharing.value).toBe(true);
      expect(s.list).toHaveBeenCalledTimes(2); expect(s.watchPosition).toHaveBeenCalledOnce();
      await vi.advanceTimersByTimeAsync(1); await pending;
      expect(s.manager.mission.value).toBeNull(); expect(s.manager.verified.value).toBe(false);
      expect(s.manager.hadActiveMission.value).toBe(true); expect(s.manager.refreshing.value).toBe(false);
      expect(s.manager.live.sharing.value).toBe(false); expect(s.clear).toHaveBeenCalledOnce(); expect(signal.aborted).toBe(true);
      s.fixes[0]!({ lat: 35.8, lon: 51.5 });
      expect(s.session.emitted.filter(event => event === MISSION_LOCATION_PUBLISH_EVENT)).toHaveLength(1);
      s.list.mockResolvedValue(page([])); await s.manager.refresh();
      held.resolve(page([active])); await settleAssignment();
      expect(s.manager.verified.value).toBe(true); expect(s.manager.mission.value).toBeNull();
      expect(s.watchPosition).toHaveBeenCalledOnce(); expect(s.manager.error.value).toBeNull();
    } finally { s.scope.stop(); }
    expect(vi.getTimerCount()).toBe(0);
  });
  it("bounds hung session recovery too and cannot begin HTTP after the attempt has timed out", async () => {
    const session = deferred<void>(), s = mountBounded(assignmentList(), () => session.promise);
    try {
      await vi.advanceTimersByTimeAsync(MISSION_ASSIGNMENT_DEADLINE_MS);
      expect(s.manager.refreshing.value).toBe(false); expect(s.manager.error.value).not.toBeNull();
      session.resolve(); await settleAssignment();
      expect(s.list).not.toHaveBeenCalled(); expect(s.watchPosition).not.toHaveBeenCalled();
      expect(s.manager.verified.value).toBe(false);
    } finally { s.scope.stop(); }
    expect(vi.getTimerCount()).toBe(0);
  });
  it("allows a fresh retry after timeout, but never lets the old request overwrite the newer identity", async () => {
    const held = deferred<ReturnType<typeof page>>(), s = mountBounded(assignmentList().mockReturnValueOnce(held.promise));
    try {
      await settleAssignment(); await vi.advanceTimersByTimeAsync(MISSION_ASSIGNMENT_DEADLINE_MS);
      s.manager.retry(); await settleAssignment();
      expect(s.list).toHaveBeenCalledTimes(2); expect(s.manager.mission.value?.id).toBe(missionId);
      expect(s.manager.verified.value).toBe(true); expect(s.manager.live.sharing.value).toBe(true);
      held.resolve(page([])); await settleAssignment();
      expect(s.manager.mission.value?.id).toBe(missionId); expect(s.manager.live.sharing.value).toBe(true);
      expect(s.watchPosition).toHaveBeenCalledOnce();
    } finally { s.scope.stop(); }
  });
  it("aborts a replaced login immediately and fences its ignored-abort reply from the new session", async () => {
    const held = deferred<ReturnType<typeof page>>(), s = mountBounded(assignmentList().mockReturnValueOnce(held.promise).mockResolvedValue(page([])));
    try {
      await settleAssignment(); const signal = s.list.mock.lastCall![2]!;
      s.token.value = bearer("login-b"); expect(signal.aborted).toBe(true); expect(s.manager.verified.value).toBe(false);
      await settleAssignment(); expect(s.list).toHaveBeenCalledTimes(2); expect(s.manager.verified.value).toBe(true);
      held.resolve(page([active])); await settleAssignment();
      expect(s.manager.mission.value).toBeNull(); expect(s.watchPosition).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
    expect(vi.getTimerCount()).toBe(0);
  });
  it("keeps a same-login bearer renewal within the existing bounded attempt and publisher", async () => {
    const s = mountBounded(), held = deferred<ReturnType<typeof page>>();
    try {
      await settleAssignment(); s.list.mockReturnValueOnce(held.promise);
      const pending = s.manager.refresh(); await settleAssignment(); const signal = s.list.mock.lastCall![2]!;
      s.token.value = `${bearer("login-a")}.renewed`; expect(signal.aborted).toBe(false);
      expect(s.manager.refresh()).toBe(pending); held.resolve(page([active])); await pending; await settleAssignment();
      expect(s.manager.verified.value).toBe(true); expect(s.manager.live.sharing.value).toBe(true);
      expect(s.watchPosition).toHaveBeenCalledOnce(); expect(s.list).toHaveBeenCalledTimes(2);
    } finally { s.scope.stop(); }
  });
  it("retains one room and GPS watch across identical successful periodic verifications", async () => {
    const s = mountBounded();
    try {
      await settleAssignment(); const identity = s.manager.mission.value;
      await vi.advanceTimersByTimeAsync(60_000);
      expect(s.list).toHaveBeenCalledTimes(3); expect(s.manager.mission.value).toBe(identity);
      expect(s.watchPosition).toHaveBeenCalledOnce(); expect(s.clear).not.toHaveBeenCalled();
      expect(s.manager.live.sharing.value).toBe(true);
      expect(s.session.emitted.filter(event => event === MISSION_SUBSCRIBE_EVENT)).toHaveLength(1);
    } finally { s.scope.stop(); }
  });
  it("still replaces changed participant identity and fences the old publisher's queued fixes", async () => {
    const s = mountBounded();
    try {
      await settleAssignment(); const previous = s.manager.mission.value;
      s.list.mockResolvedValue(page([{ ...active, requesterId: "70000000-0000-4000-8000-000000000004" }]));
      await s.manager.refresh(); await settleAssignment();
      expect(s.manager.mission.value).not.toBe(previous); expect(s.watchPosition).toHaveBeenCalledTimes(2);
      expect(s.clear).toHaveBeenCalledOnce();
      s.fixes[0]!({ lat: 35.7, lon: 51.4 });
      expect(s.session.emitted.filter(event => event === MISSION_LOCATION_PUBLISH_EVENT)).toHaveLength(0);
      s.fixes[1]!({ lat: 35.7, lon: 51.4 });
      expect(s.session.emitted.filter(event => event === MISSION_LOCATION_PUBLISH_EVENT)).toHaveLength(1);
    } finally { s.scope.stop(); }
  });
  it("supersedes and aborts a pending periodic read after a terminal room event, then verifies freshly", async () => {
    const s = mountBounded(), held = deferred<ReturnType<typeof page>>();
    try {
      await settleAssignment(); s.list.mockReturnValueOnce(held.promise).mockResolvedValueOnce(page([{ ...active, status: "completed" }]));
      const old = s.manager.refresh(); await settleAssignment(); const signal = s.list.mock.lastCall![2]!;
      s.session.listeners.get(MISSION_STATUS_UPDATED_EVENT)?.({ missionId, status: "completed", by: rescuerId, at: new Date().toISOString() });
      expect(signal.aborted).toBe(true); expect(s.manager.verified.value).toBe(false); expect(s.manager.mission.value).toBeNull();
      await old; await settleAssignment(); expect(s.list).toHaveBeenCalledTimes(3);
      expect(s.manager.verified.value).toBe(true); expect(s.clear).toHaveBeenCalledOnce();
      held.resolve(page([active])); await settleAssignment();
      expect(s.manager.mission.value).toBeNull(); expect(s.watchPosition).toHaveBeenCalledOnce();
    } finally { s.scope.stop(); }
  });
  it("retains the new session's pending attempt if login changes synchronously during refresh setup", async () => {
    const s = mountBounded(), next = deferred<ReturnType<typeof page>>();
    try {
      await settleAssignment(); let switched = false;
      s.scope.run(() => watch(s.manager.refreshing, value => {
        if (value && !switched) { switched = true; s.token.value = bearer("login-b"); }
      }, { flush: "sync" }));
      s.list.mockReturnValueOnce(next.promise);
      const old = s.manager.refresh(); await old; await settleAssignment();
      const current = s.manager.refresh();
      expect(current).not.toBe(old); expect(s.manager.refreshing.value).toBe(true);
      expect(s.manager.verified.value).toBe(false); expect(s.list).toHaveBeenCalledTimes(2);
      next.resolve(page([])); await current;
      expect(s.manager.verified.value).toBe(true); expect(s.manager.refreshing.value).toBe(false);
    } finally { s.scope.stop(); }
  });
  it("supersedes a pre-acceptance list immediately after server-confirmed acceptance", async () => {
    const held = deferred<ReturnType<typeof page>>(), s = mountBounded(assignmentList().mockReturnValueOnce(held.promise));
    try {
      await settleAssignment(); const signal = s.list.mock.lastCall![2]!;
      await s.manager.verifyAcceptedAssignment(); await settleAssignment();
      expect(signal.aborted).toBe(true); expect(s.list).toHaveBeenCalledTimes(2);
      expect(s.manager.mission.value?.id).toBe(missionId); expect(s.manager.verified.value).toBe(true);
      expect(s.manager.live.sharing.value).toBe(true);
      held.resolve(page([])); await settleAssignment();
      expect(s.manager.mission.value?.id).toBe(missionId); expect(s.watchPosition).toHaveBeenCalledOnce();
    } finally { s.scope.stop(); }
  });
  it("cancels every timer and read and rejects retained refresh/retry after disposal", async () => {
    const s = mountBounded(), held = deferred<ReturnType<typeof page>>();
    await settleAssignment(); s.list.mockReturnValueOnce(held.promise);
    const pending = s.manager.refresh(); await settleAssignment(); const signal = s.list.mock.lastCall![2]!;
    s.scope.stop(); await pending;
    expect(signal.aborted).toBe(true); expect(vi.getTimerCount()).toBe(0);
    expect(s.manager.mission.value).toBeNull(); expect(s.manager.verified.value).toBe(false); expect(s.manager.refreshing.value).toBe(false);
    await s.manager.refresh(); await s.manager.verifyAcceptedAssignment(); s.manager.retry(); held.resolve(page([active])); await settleAssignment();
    expect(s.list).toHaveBeenCalledTimes(2); expect(s.watchPosition).toHaveBeenCalledOnce(); expect(s.clear).toHaveBeenCalledOnce();
  });
});
