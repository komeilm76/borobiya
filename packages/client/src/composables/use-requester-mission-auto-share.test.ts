import { effectScope, ref, watch } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mission } from "@shared/index";
import { listRequesterMissions } from "@/api/mission";
import type { RealtimeClient } from "@/services/socket";
import { MISSION_LOCATION_PUBLISH_EVENT, MISSION_STATUS_UPDATED_EVENT, MISSION_SUBSCRIBE_EVENT } from "@/services/socket-events";
import { REQUESTER_ASSIGNMENT_DEADLINE_MS, useRequesterMissionAutoShare } from "./use-requester-mission-auto-share";

const requesterId = "70000000-0000-4000-8000-000000000001";
const first = { id: "70000000-0000-4000-8000-000000000002", requesterId,
  rescuerId: "70000000-0000-4000-8000-000000000003", status: "pending" } as Mission;
const second = { id: "70000000-0000-4000-8000-000000000004", requesterId,
  rescuerId: "70000000-0000-4000-8000-000000000005", status: "on_the_way" } as Mission;
const bearer = (sessionId: string) => `x.${btoa(JSON.stringify({ sub: requesterId, role: "user", deviceId: "phone", sessionId }))}.x`;
const page = (items: Mission[], totalPages = 1) => ({ items, totalPages });
function fakeSocket() {
  const emitted: string[] = [], listeners = new Map<string, (payload: unknown) => void>();
  const socket = { connected: true, on: vi.fn((event: string, callback: (payload: unknown) => void) => { listeners.set(event, callback); }), timeout: vi.fn(() => ({
    emit: (event: string, _body: unknown, ack: (error: null, result: { ok: true }) => void) => {
      emitted.push(event); ack(null, { ok: true });
    }
  })) };
  const close = vi.fn();
  return { emitted, listeners, close, client: { socket, close, connect: vi.fn(), updateToken: vi.fn() } as unknown as RealtimeClient };
}

describe("requester app-owned private sharing across multiple assignments", () => {
  it("publishes to every active mission, never a terminal row, and stops only the ended assignment", async () => {
    const sockets = [fakeSocket(), fakeSocket()];
    const disposer = vi.fn();
    const watchPosition = vi.fn(() => disposer);
    const list = vi.fn(async () => page([first, second]));
    let index = 0;
    const scope = effectScope();
    const manager = scope.run(() => useRequesterMissionAutoShare(ref(bearer("login-a")), ref(requesterId), undefined,
      { list, live: { openSocket: async () => sockets[index++]!.client, watchPosition } }))!;
    try {
      await vi.waitFor(() => expect(manager.isSharingMission(second.id)).toBe(true));
      expect(watchPosition).toHaveBeenCalledOnce(); // One native GPS watch, two private mission sockets.
      expect(manager.missions.value.map((mission) => mission.id)).toEqual([first.id, second.id]);
      expect(manager.isSharingMission(first.id)).toBe(true);
      expect(manager.isSharingMission(second.id)).toBe(true);
      expect(sockets.every((socket) => socket.emitted.includes(MISSION_SUBSCRIBE_EVENT))).toBe(true);
      list.mockResolvedValue(page([{ ...first, status: "completed" }, second]));
      await manager.refresh();
      expect(manager.isSharingMission(first.id)).toBe(false);
      expect(manager.isSharingMission(second.id)).toBe(true);
      expect(disposer).not.toHaveBeenCalled(); // The other mission still needs GPS.
    } finally { scope.stop(); }
    expect(disposer).toHaveBeenCalledOnce();
  });

  it("paginates active assignments and fails closed when verification fails", async () => {
    const list = vi.fn(async (_token: string, pageNumber = 1) => page(
      pageNumber === 1 ? [first] : [second, { ...first, status: "completed" }], 2));
    const sockets = [fakeSocket(), fakeSocket()];
    let index = 0;
    const token = ref(bearer("login-a"));
    const watchPosition = vi.fn(() => vi.fn());
    const scope = effectScope();
    const manager = scope.run(() => useRequesterMissionAutoShare(token, ref(requesterId), undefined,
      { list, live: { openSocket: async () => sockets[index++]!.client, watchPosition } }))!;
    try {
      await vi.waitFor(() => expect(manager.missions.value).toHaveLength(2));
      expect(list.mock.calls.map((args) => args[1])).toEqual([1, 2]);
      list.mockRejectedValue(new Error("offline"));
      await manager.refresh();
      expect(manager.missions.value).toHaveLength(0);
      expect(manager.isSharingMission(first.id)).toBe(false);
      expect(manager.isSharingMission(second.id)).toBe(false);
      expect(manager.error.value).toContain("تأیید نشد");
    } finally { scope.stop(); }
  });

  it("rejects an old requester's late list after a JWT session replacement", async () => {
    let resolve!: (value: ReturnType<typeof page>) => void;
    const pending = new Promise<ReturnType<typeof page>>((done) => { resolve = done; });
    const list = vi.fn().mockReturnValueOnce(pending).mockResolvedValue(page([]));
    const token = ref(bearer("login-a"));
    const scope = effectScope();
    const manager = scope.run(() => useRequesterMissionAutoShare(token, ref(requesterId), undefined, { list }))!;
    try {
      await vi.waitFor(() => expect(list).toHaveBeenCalledOnce());
      token.value = bearer("login-b");
      resolve(page([first]));
      await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2));
      expect(manager.missions.value).toEqual([]);
    } finally { scope.stop(); }
  });
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
function assignmentList() {
  return vi.fn(async (_token: string, _page = 1, _sosId?: string, _signal?: AbortSignal) => page([first, second]));
}
async function settle() { for (let i = 0; i < 30; i++) await Promise.resolve(); }
function mountBounded(list = assignmentList(), ensureSession?: () => Promise<unknown>) {
  const scope = effectScope(), token = ref(bearer("login-a")), sockets: ReturnType<typeof fakeSocket>[] = [];
  const clear = vi.fn(), fixes: ((fix: { lat: number; lon: number }) => void)[] = [];
  const failures: ((denied: boolean) => void)[] = [];
  const watchPosition = vi.fn((fix: typeof fixes[number], error: typeof failures[number]) => { fixes.push(fix); failures.push(error); return clear; });
  const manager = scope.run(() => useRequesterMissionAutoShare(token, ref(requesterId), ensureSession,
    { list, live: { openSocket: async () => { const socket = fakeSocket(); sockets.push(socket); return socket.client; }, watchPosition } }))!;
  return { scope, token, sockets, clear, fixes, watchPosition, manager, list, failures };
}
describe("bounded multi-mission requester verification", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-06T12:00:00Z")); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  it("bounds a cold held read, aborts it and rejects its late authorization", async () => {
    const held = deferred<ReturnType<typeof page>>(), s = mountBounded(assignmentList().mockReturnValueOnce(held.promise));
    try {
      await settle(); const signal = s.list.mock.lastCall![3]!;
      await vi.advanceTimersByTimeAsync(REQUESTER_ASSIGNMENT_DEADLINE_MS);
      expect(signal.aborted).toBe(true); expect(s.manager.refreshing.value).toBe(false);
      expect(s.manager.verified.value).toBe(false); expect(s.manager.error.value).toContain("تأیید نشد");
      held.resolve(page([first, second])); await settle();
      expect(s.manager.missions.value).toEqual([]); expect(s.watchPosition).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
    expect(vi.getTimerCount()).toBe(0);
  });
  it("shares one exact deadline across all pages and coalesced retry/poll calls, never authorizing partial pages", async () => {
    const s = mountBounded(), p1 = deferred<ReturnType<typeof page>>(), p2 = deferred<ReturnType<typeof page>>();
    try {
      await settle(); expect(s.manager.isSharingMission(second.id)).toBe(true);
      s.list.mockReturnValueOnce(p1.promise).mockReturnValueOnce(p2.promise);
      const task = s.manager.refresh(); await settle(); const signal = s.list.mock.lastCall![3]!;
      await vi.advanceTimersByTimeAsync(7_000); p1.resolve(page([first], 3)); await settle();
      expect(s.list.mock.lastCall![1]).toBe(2); expect(s.list.mock.lastCall![3]).toBe(signal);
      expect(s.manager.refresh()).toBe(task); s.manager.retry(first.id);
      await vi.advanceTimersByTimeAsync(4_999);
      expect(s.manager.isSharingMission(second.id)).toBe(true); expect(s.clear).not.toHaveBeenCalled();
      expect(s.list).toHaveBeenCalledTimes(3); expect(s.watchPosition).toHaveBeenCalledOnce();
      await vi.advanceTimersByTimeAsync(1); await task;
      expect(s.manager.verified.value).toBe(false); expect(s.manager.missions.value).toEqual([]);
      expect(s.manager.publishers.value.size).toBe(0); expect(s.clear).toHaveBeenCalledOnce();
      s.fixes[0]!({ lat: 35.7, lon: 51.4 });
      expect(s.sockets.every(socket => !socket.emitted.includes(MISSION_LOCATION_PUBLISH_EVENT))).toBe(true);
      p2.resolve(page([second], 3)); await settle();
      expect(s.list).toHaveBeenCalledTimes(3); expect(s.watchPosition).toHaveBeenCalledOnce();
      await s.manager.refresh(); await settle();
      expect(s.manager.verified.value).toBe(true); expect(s.manager.isSharingMission(second.id)).toBe(true);
      expect(s.watchPosition).toHaveBeenCalledTimes(2); expect(s.manager.error.value).toBeNull();
    } finally { s.scope.stop(); }
    expect(vi.getTimerCount()).toBe(0);
  });
  it("bounds response-body parsing through the real API adapter even when abort is ignored", async () => {
    const body = deferred<unknown>();
    const response = new Response(); vi.spyOn(response, "json").mockReturnValue(body.promise);
    const fetcher = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => response);
    vi.stubGlobal("fetch", fetcher);
    const s = mountBounded(vi.fn(listRequesterMissions));
    try {
      await settle(); expect(fetcher).toHaveBeenCalledOnce();
      await vi.advanceTimersByTimeAsync(REQUESTER_ASSIGNMENT_DEADLINE_MS);
      expect(fetcher.mock.calls[0]![1]!.signal!.aborted).toBe(true);
      expect(s.manager.refreshing.value).toBe(false); expect(s.manager.verified.value).toBe(false);
      body.resolve({ items: [], total: 0, page: 1, limit: 50, totalPages: 0 }); await settle();
      expect(s.manager.verified.value).toBe(false); expect(s.watchPosition).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });
  it("does not publish even the first page until a complete initial snapshot is verified", async () => {
    const held = deferred<ReturnType<typeof page>>();
    const s = mountBounded(assignmentList().mockResolvedValueOnce(page([first], 2)).mockReturnValueOnce(held.promise));
    try {
      await settle(); expect(s.list).toHaveBeenCalledTimes(2); expect(s.manager.missions.value).toEqual([]);
      expect(s.watchPosition).not.toHaveBeenCalled(); expect(s.manager.verified.value).toBe(false);
      held.resolve(page([second], 2)); await s.manager.refresh(); await settle();
      expect(s.manager.missions.value.map(item => item.id)).toEqual([first.id, second.id]);
      expect(s.manager.isSharingMission(first.id)).toBe(true); expect(s.manager.isSharingMission(second.id)).toBe(true);
      expect(s.watchPosition).toHaveBeenCalledOnce();
    } finally { s.scope.stop(); }
  });
  it("bounds hung session recovery and cannot start HTTP when recovery eventually completes", async () => {
    const held = deferred<void>(), s = mountBounded(assignmentList(), () => held.promise);
    try {
      await settle(); await vi.advanceTimersByTimeAsync(REQUESTER_ASSIGNMENT_DEADLINE_MS);
      held.resolve(); await settle();
      expect(s.list).not.toHaveBeenCalled(); expect(s.manager.verified.value).toBe(false);
      expect(s.manager.refreshing.value).toBe(false); expect(s.watchPosition).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });
  it("ignores an old late page after a newer successful empty verification", async () => {
    const s = mountBounded(), held = deferred<ReturnType<typeof page>>();
    try {
      await settle(); s.list.mockReturnValueOnce(held.promise); const task = s.manager.refresh(); await settle();
      await vi.advanceTimersByTimeAsync(REQUESTER_ASSIGNMENT_DEADLINE_MS); await task;
      s.list.mockResolvedValue(page([])); await s.manager.refresh();
      held.resolve(page([first, second], 3)); await settle();
      expect(s.manager.verified.value).toBe(true); expect(s.manager.missions.value).toEqual([]);
      expect(s.list).toHaveBeenCalledTimes(3); expect(s.watchPosition).toHaveBeenCalledOnce();
    } finally { s.scope.stop(); }
  });
  it("retains rooms and the single native watch through same-login renewal and repeated polls", async () => {
    const s = mountBounded();
    try {
      await settle(); const entries = [...s.manager.publishers.value.values()];
      s.token.value = bearer("login-a") + "renewed";
      for (let i = 0; i < 3; i++) await vi.advanceTimersByTimeAsync(30_000);
      expect(s.list).toHaveBeenCalledTimes(4); expect([...s.manager.publishers.value.values()]).toEqual(entries);
      expect(s.watchPosition).toHaveBeenCalledOnce(); expect(s.clear).not.toHaveBeenCalled();
      expect(s.sockets).toHaveLength(2); expect(s.sockets.every(socket => !socket.close.mock.calls.length)).toBe(true);
    } finally { s.scope.stop(); }
  });
  it("rebuilds a changed participant's room without stopping its sibling or the native watch", async () => {
    const s = mountBounded();
    try {
      await settle(); const previous = s.manager.publishers.value.get(first.id)!;
      const sibling = s.manager.publishers.value.get(second.id)!;
      s.list.mockResolvedValue(page([{ ...first, rescuerId: "70000000-0000-4000-8000-000000000009" }, second]));
      await s.manager.refresh(); await settle();
      expect(previous.mission.value).toBeNull(); expect(previous.live.sharing.value).toBe(false);
      expect(s.manager.publishers.value.get(first.id)).not.toBe(previous);
      expect(s.manager.publishers.value.get(second.id)).toBe(sibling);
      expect(s.sockets[0]!.close).toHaveBeenCalledOnce(); expect(s.sockets[1]!.close).not.toHaveBeenCalled();
      expect(s.watchPosition).toHaveBeenCalledOnce(); expect(s.clear).not.toHaveBeenCalled();
      s.fixes[0]!({ lat: 35.7, lon: 51.4 });
      expect(s.sockets[0]!.emitted).not.toContain(MISSION_LOCATION_PUBLISH_EVENT);
      expect(s.sockets[1]!.emitted).toContain(MISSION_LOCATION_PUBLISH_EVENT);
      expect(s.sockets[2]!.emitted).toContain(MISSION_LOCATION_PUBLISH_EVENT);
    } finally { s.scope.stop(); }
  });
  it("removes a terminal room immediately, supersedes a pre-event read, and rebuilds only after fresh verification", async () => {
    const s = mountBounded(), held = deferred<ReturnType<typeof page>>(), fresh = deferred<ReturnType<typeof page>>();
    try {
      await settle(); const sibling = s.manager.publishers.value.get(second.id)!;
      s.list.mockReturnValueOnce(held.promise).mockReturnValueOnce(fresh.promise);
      const task = s.manager.refresh(); await settle(); const signal = s.list.mock.lastCall![3]!;
      s.sockets[0]!.listeners.get(MISSION_STATUS_UPDATED_EVENT)!({ missionId: first.id, status: "completed", by: requesterId, at: new Date().toISOString() });
      expect(s.manager.isSharingMission(first.id)).toBe(false); expect(s.manager.isSharingMission(second.id)).toBe(true);
      expect(signal.aborted).toBe(true); expect(s.manager.verified.value).toBe(false);
      expect(s.manager.missions.value.map(item => item.id)).toEqual([second.id]);
      await settle(); expect(s.list).toHaveBeenCalledTimes(3);
      held.resolve(page([first, second])); await task;
      expect(s.manager.isSharingMission(first.id)).toBe(false);
      fresh.resolve(page([first, second])); await s.manager.refresh(); await settle();
      expect(s.manager.isSharingMission(first.id)).toBe(true); expect(s.manager.publishers.value.get(second.id)).toBe(sibling);
      expect(s.watchPosition).toHaveBeenCalledOnce(); expect(s.clear).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });
  it("rejects callbacks from a stopped native watch after timeout and successful recovery", async () => {
    const s = mountBounded(), held = deferred<ReturnType<typeof page>>();
    try {
      await settle(); s.list.mockReturnValueOnce(held.promise); const task = s.manager.refresh(); await settle();
      await vi.advanceTimersByTimeAsync(REQUESTER_ASSIGNMENT_DEADLINE_MS); await task;
      await s.manager.refresh(); await settle();
      expect(s.watchPosition).toHaveBeenCalledTimes(2);
      s.fixes[0]!({ lat: 35.7, lon: 51.4 }); s.failures[0]!(true);
      expect(s.manager.isSharingMission(first.id)).toBe(true); expect(s.manager.isSharingMission(second.id)).toBe(true);
      expect(s.sockets.every(socket => !socket.emitted.includes(MISSION_LOCATION_PUBLISH_EVENT))).toBe(true);
      s.fixes[1]!({ lat: 35.8, lon: 51.5 });
      expect(s.sockets.slice(2).every(socket => socket.emitted.includes(MISSION_LOCATION_PUBLISH_EVENT))).toBe(true);
    } finally { s.scope.stop(); }
  });
  it("aborts the old session's later page and synchronously revokes both existing rooms", async () => {
    const s = mountBounded(), held = deferred<ReturnType<typeof page>>();
    try {
      await settle(); s.list.mockResolvedValueOnce(page([first], 2)).mockReturnValueOnce(held.promise).mockResolvedValue(page([]));
      const task = s.manager.refresh(); await settle(); const signal = s.list.mock.lastCall![3]!;
      s.token.value = bearer("login-b");
      expect(signal.aborted).toBe(true); expect(s.manager.missions.value).toEqual([]);
      expect(s.clear).toHaveBeenCalledOnce();
      await s.manager.refresh(); held.resolve(page([second], 3)); await task; await settle();
      expect(s.manager.verified.value).toBe(true); expect(s.manager.missions.value).toEqual([]);
      expect(s.list).toHaveBeenCalledTimes(4); expect(s.sockets).toHaveLength(2);
    } finally { s.scope.stop(); }
  });
  it("keeps the new session's pending identity during synchronous login change at setup", async () => {
    const s = mountBounded(), held = deferred<ReturnType<typeof page>>();
    try {
      await settle(); s.list.mockReturnValueOnce(held.promise);
      const stop = watch(s.manager.refreshing, value => { if (value) s.token.value = bearer("login-b"); }, { flush: "sync" });
      const old = s.manager.refresh(), current = s.manager.refresh(); stop();
      expect(current).not.toBe(old); expect(s.manager.refresh()).toBe(current);
      await settle(); held.resolve(page([])); await current; await old;
      expect(s.manager.verified.value).toBe(true); expect(s.manager.refreshing.value).toBe(false);
    } finally { s.scope.stop(); }
  });
  it("disposes every staged room when login changes synchronously while constructing a later room", async () => {
    let s!: ReturnType<typeof mountBounded>, calls = 0;
    const ensureSession = vi.fn(async () => { if (++calls === 3) s.token.value = bearer("login-b"); });
    s = mountBounded(assignmentList().mockResolvedValueOnce(page([first, second])).mockResolvedValue(page([])), ensureSession);
    try {
      await settle(); await s.manager.refresh(); await settle();
      expect(s.manager.missions.value).toEqual([]); expect(s.manager.publishers.value.size).toBe(0);
      expect(s.watchPosition).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
    await settle(); expect(vi.getTimerCount()).toBe(0);
  });
  it("cleans synchronous native denial and retries siblings with only one new shared watch", async () => {
    const scope = effectScope(), clear = vi.fn(); let denied = true;
    const watchPosition = vi.fn((_fix: (value: { lat: number; lon: number }) => void, error: (value: boolean) => void) => {
      if (denied) error(true); return clear;
    });
    const manager = scope.run(() => useRequesterMissionAutoShare(ref(bearer("login-a")), ref(requesterId), undefined,
      { list: assignmentList(), live: { openSocket: async () => fakeSocket().client, watchPosition } }))!;
    try {
      await settle(); expect(manager.isSharingMission(first.id)).toBe(false); expect(manager.isSharingMission(second.id)).toBe(false);
      expect(clear).toHaveBeenCalledTimes(2); expect(watchPosition).toHaveBeenCalledTimes(2);
      denied = false; manager.retry(first.id); manager.retry(second.id);
      expect(manager.isSharingMission(first.id)).toBe(true); expect(manager.isSharingMission(second.id)).toBe(true);
      expect(watchPosition).toHaveBeenCalledTimes(3); expect(clear).toHaveBeenCalledTimes(2);
    } finally { scope.stop(); }
    expect(clear).toHaveBeenCalledTimes(3); expect(vi.getTimerCount()).toBe(0);
  });
  it("aborts reads and timers on disposal and fences retained refresh/retry/socket/GPS callbacks", async () => {
    const s = mountBounded(), held = deferred<ReturnType<typeof page>>();
    await settle(); s.list.mockReturnValueOnce(held.promise); const task = s.manager.refresh(); await settle();
    const signal = s.list.mock.lastCall![3]!;
    s.scope.stop(); expect(signal.aborted).toBe(true); expect(s.clear).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0); expect(s.manager.verified.value).toBe(false);
    await s.manager.refresh(); s.manager.retry(first.id);
    s.fixes[0]!({ lat: 35.7, lon: 51.4 });
    s.sockets[0]!.listeners.get(MISSION_STATUS_UPDATED_EVENT)!({ missionId: first.id, status: "completed", by: requesterId, at: new Date().toISOString() });
    held.resolve(page([first, second], 3)); await task; await settle();
    expect(s.manager.publishers.value.size).toBe(0); expect(s.manager.missions.value).toEqual([]);
    expect(s.list).toHaveBeenCalledTimes(2); expect(s.watchPosition).toHaveBeenCalledOnce();
    expect(s.sockets.every(socket => !socket.emitted.includes(MISSION_LOCATION_PUBLISH_EVENT))).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});
