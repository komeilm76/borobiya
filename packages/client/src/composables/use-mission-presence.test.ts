import { effectScope, nextTick, ref, watch } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MissionPresence } from "@shared/index";
import { useMissionPresence } from "./use-mission-presence";

const missionId = "70000000-0000-4000-8000-000000000001";
const otherMissionId = "70000000-0000-4000-8000-000000000002";
function bearer(sub: string, sessionId: string, nonce = 0) {
  return `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ sub, sessionId, nonce }))}.signature`;
}
const result = (id = missionId): MissionPresence => ({ missionId: id,
  requester: { online: true, lastSeenAt: "2026-10-25T12:00:00Z" },
  rescuer: { online: false, lastSeenAt: "2026-10-25T11:58:00Z" } });

async function settle() { for (let i = 0; i < 12; i++) await Promise.resolve(); await nextTick(); }

describe("mission-scoped transport presence", () => {
  it("ignores a late read after a mission/account switch and clears its poller on unmount", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-25T12:00:00Z"));
    const pending: Array<{ signal: AbortSignal; resolve: (value: MissionPresence) => void }> = [];
    const read = vi.fn((_token: string, _id: string, signal?: AbortSignal) =>
      new Promise<MissionPresence>((resolve) => pending.push({ signal: signal!, resolve })));
    const id = ref<string | null>(missionId);
    const user = ref<string | null>("u1");
    const scope = effectScope();
    try {
      const presence = scope.run(() => useMissionPresence(id, ref("jwt"), user, read))!;
      await settle();
      id.value = otherMissionId;
      await settle();
      expect(pending[0]?.signal.aborted).toBe(true);
      pending[0]!.resolve(result(missionId));
      await settle();
      expect(presence.requester.value).toBe("unknown");
      pending[1]!.resolve(result(otherMissionId));
      await settle();
      expect(presence.requester.value).toBe("online");
      expect(presence.rescuer.value).toBe("grace");
      user.value = null;
      await settle();
      expect(presence.snapshot.value).toBeNull();
      vi.advanceTimersByTime(60_000);
      expect(read).toHaveBeenCalledTimes(2);
    } finally { scope.stop(); vi.useRealTimers(); }
  });

  it("clears another account's mission presence and aborts its read synchronously", async () => {
    vi.useFakeTimers();
    const token = ref<string | null>("jwt");
    const owner = ref<string | null>("u1");
    const id = ref<string | null>(missionId);
    const reads: Array<{ signal: AbortSignal; resolve: (value: MissionPresence) => void }> = [];
    const read = vi.fn((_bearer: string, _id: string, signal?: AbortSignal) =>
      new Promise<MissionPresence>((resolve) => reads.push({ signal: signal!, resolve })));
    const scope = effectScope();
    try {
      const presence = scope.run(() => useMissionPresence(id, token, owner, read))!;
      await settle();
      reads[0]!.resolve(result());
      await settle();
      expect(presence.snapshot.value?.missionId).toBe(missionId);
      const pending = presence.refresh();
      await settle();
      owner.value = "u2";
      expect(presence.snapshot.value).toBeNull();
      expect(presence.requester.value).toBe("unknown");
      expect(reads[1]!.signal.aborted).toBe(true);
      reads[1]!.resolve(result());
      await pending;
      expect(presence.snapshot.value).toBeNull();
      reads[2]!.resolve(result());
      await settle();
      expect(presence.snapshot.value?.missionId).toBe(missionId);
      token.value = null;
      expect(presence.snapshot.value).toBeNull();
      vi.advanceTimersByTime(60_000);
      expect(read).toHaveBeenCalledTimes(3); // two for u1, one for u2 before logout
    } finally { scope.stop(); vi.useRealTimers(); }
  });

  it("preserves presence through a same-session bearer renewal and polls with the new token", async () => {
    vi.useFakeTimers();
    const first = bearer("u1", "session-1");
    const next = bearer("u1", "session-1", 1);
    const token = ref<string | null>(first);
    const read = vi.fn(async (_bearer: string, id: string) => result(id));
    const scope = effectScope();
    try {
      const presence = scope.run(() => useMissionPresence(ref(missionId), token, ref("u1"), read))!;
      await settle();
      token.value = next;
      await settle();
      expect(presence.snapshot.value?.missionId).toBe(missionId);
      expect(read).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(30_000);
      await settle();
      expect(read).toHaveBeenLastCalledWith(next, missionId, expect.any(AbortSignal));
    } finally { scope.stop(); vi.useRealTimers(); }
  });

  it("retries a rejected in-flight read with a renewed bearer without erasing the last known badge", async () => {
    const token = ref<string | null>(bearer("u1", "session-1"));
    let rejectOld!: (reason: Error) => void;
    const read = vi.fn().mockResolvedValueOnce(result()).mockImplementationOnce(() =>
      new Promise<MissionPresence>((_resolve, reject) => { rejectOld = reject; }))
      .mockResolvedValueOnce(result());
    const scope = effectScope();
    try {
      const presence = scope.run(() => useMissionPresence(ref(missionId), token, ref("u1"), read))!;
      await settle();
      const pending = presence.refresh();
      await settle();
      const next = bearer("u1", "session-1", 1);
      token.value = next;
      rejectOld(new Error("old token rejected"));
      await pending;
      await settle();
      expect(read).toHaveBeenCalledTimes(3);
      expect(read).toHaveBeenLastCalledWith(next, missionId, expect.any(AbortSignal));
      expect(presence.snapshot.value?.missionId).toBe(missionId);
    } finally { scope.stop(); }
  });

  it("clears a previous session's badge immediately and rejects its late poll", async () => {
    const token = ref<string | null>(bearer("u1", "session-1"));
    const reads: Array<{ signal: AbortSignal; resolve: (value: MissionPresence) => void }> = [];
    const read = vi.fn((_bearer: string, _id: string, signal?: AbortSignal) =>
      new Promise<MissionPresence>((resolve) => reads.push({ signal: signal!, resolve })));
    const scope = effectScope();
    try {
      const presence = scope.run(() => useMissionPresence(ref(missionId), token, ref("u1"), read))!;
      await settle();
      reads[0]!.resolve(result());
      await settle();
      const pending = presence.refresh();
      await settle();
      token.value = bearer("u1", "session-2");
      expect(presence.snapshot.value).toBeNull();
      expect(reads[1]!.signal.aborted).toBe(true);
      reads[1]!.resolve(result());
      await pending;
      expect(presence.snapshot.value).toBeNull();
      reads[2]!.resolve(result());
      await settle();
      expect(presence.snapshot.value?.missionId).toBe(missionId);
    } finally { scope.stop(); }
  });

  it("does not read presence with a JWT for a different displayed account", async () => {
    const token = ref<string | null>(bearer("u1", "session-1"));
    const owner = ref<string | null>("u2");
    const read = vi.fn(async (_bearer: string, id: string) => result(id));
    const scope = effectScope();
    try {
      const presence = scope.run(() => useMissionPresence(ref(missionId), token, owner, read))!;
      await settle();
      expect(read).not.toHaveBeenCalled();
      expect(presence.snapshot.value).toBeNull();
      owner.value = "u1";
      await settle();
      expect(read).toHaveBeenCalledTimes(1);
      expect(presence.snapshot.value?.missionId).toBe(missionId);
    } finally { scope.stop(); }
  });

  it("does not display a previous mission's badge between a selection and its next read", async () => {
    const id = ref<string | null>(missionId);
    const read = vi.fn(async (_bearer: string, selected: string) => result(selected));
    const scope = effectScope();
    try {
      const presence = scope.run(() => useMissionPresence(id, ref("jwt"), ref("u1"), read))!;
      await settle();
      expect(presence.snapshot.value?.missionId).toBe(missionId);
      id.value = otherMissionId;
      expect(presence.snapshot.value).toBeNull();
      await settle();
      expect(presence.snapshot.value?.missionId).toBe(otherMissionId);
    } finally { scope.stop(); }
  });

  it("does not keep stale connected state when a poll fails, and never accepts another mission ID", async () => {
    const read = vi.fn().mockResolvedValueOnce(result(otherMissionId)).mockResolvedValueOnce(result())
      .mockRejectedValueOnce(new Error("offline"));
    const scope = effectScope();
    try {
      const presence = scope.run(() => useMissionPresence(ref(missionId), ref("jwt"), ref("u1"), read))!;
      await settle();
      expect(presence.requester.value).toBe("unknown");
      await presence.refresh();
      expect(presence.snapshot.value?.missionId).toBe(missionId);
      await presence.refresh();
      expect(presence.snapshot.value).toBeNull();
    } finally { scope.stop(); }
  });
});


function held<T>() {
  let resolve!: (value: T) => void, reject!: (cause: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject };
}
describe("bounded presence ownership", () => {
  afterEach(() => { vi.useRealTimers(); });
  it("coalesces calls without extending the exact deadline and replaces unverified badges with unknown", async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-10-25T12:00:00Z"));
    const old = held<MissionPresence>(), read = vi.fn().mockResolvedValueOnce(result()).mockReturnValueOnce(old.promise).mockResolvedValue(result());
    const scope = effectScope(); const presence = scope.run(() => useMissionPresence(ref(missionId), ref("jwt"), ref("u1"), read))!;
    try {
      await settle(); expect(presence.requester.value).toBe("online");
      const task = presence.refresh(); expect(presence.refresh()).toBe(task); await settle();
      const signal = read.mock.calls[1]![2] as AbortSignal;
      await vi.advanceTimersByTimeAsync(11_999); expect(signal.aborted).toBe(false); expect(presence.refresh()).toBe(task);
      expect(presence.requester.value).toBe("online"); await vi.advanceTimersByTimeAsync(1); await task;
      expect(signal.aborted).toBe(true); expect(presence.snapshot.value).toBeNull(); expect(presence.requester.value).toBe("unknown");
      expect(presence.rescuer.value).toBe("unknown"); expect(read).toHaveBeenCalledTimes(2);
      await presence.refresh(); old.resolve(result(otherMissionId)); await settle();
      expect(presence.snapshot.value?.missionId).toBe(missionId); expect(read).toHaveBeenCalledTimes(3);
      expect(vi.getTimerCount()).toBe(1); // the one live poll interval, no read deadline left
    } finally { scope.stop(); } expect(vi.getTimerCount()).toBe(0);
  });

  it("uses the original budget for a renewed-bearer retry and never retries expired work", async () => {
    vi.useFakeTimers(); const token = ref<string | null>(bearer("u1", "same")), old = held<MissionPresence>(), retried = held<MissionPresence>();
    const read = vi.fn().mockReturnValueOnce(old.promise).mockReturnValueOnce(retried.promise);
    const scope = effectScope(); const presence = scope.run(() => useMissionPresence(ref(missionId), token, ref("u1"), read))!;
    try {
      const task = presence.refresh(); await vi.advanceTimersByTimeAsync(11_000); token.value = bearer("u1", "same", 1);
      old.reject(new Error("old credential")); await vi.advanceTimersByTimeAsync(0);
      expect(read).toHaveBeenCalledTimes(2); expect(read.mock.calls[0]![2]).toBe(read.mock.calls[1]![2]);
      await vi.advanceTimersByTimeAsync(999); expect(presence.refresh()).toBe(task);
      await vi.advanceTimersByTimeAsync(1); await task; expect(presence.requester.value).toBe("unknown");
      token.value = bearer("u1", "same", 2); retried.reject(new Error("late retry")); await settle(); expect(read).toHaveBeenCalledTimes(2);
    } finally { scope.stop(); } expect(vi.getTimerCount()).toBe(0);
  });

  for (const change of ["stop", "mission", "relogin", "dispose"] as const) it(`settles held reads on ${change} and cannot adopt late results`, async () => {
    vi.useFakeTimers(); const id = ref<string | null>(missionId), token = ref<string | null>(bearer("u1", "one"));
    const old = held<MissionPresence>(); const read = vi.fn().mockReturnValueOnce(old.promise).mockResolvedValue(result());
    const scope = effectScope(), presence = scope.run(() => useMissionPresence(id, token, ref("u1"), read))!;
    const task = presence.refresh(); await settle(); const signal = read.mock.calls[0]![2] as AbortSignal;
    if (change === "stop") presence.stop(); else if (change === "mission") id.value = otherMissionId;
    else if (change === "relogin") token.value = bearer("u1", "two"); else scope.stop();
    await task; expect(signal.aborted).toBe(true); old.resolve(result()); await settle();
    if (change === "stop" || change === "dispose") expect(presence.snapshot.value).toBeNull();
    if (change === "dispose") { await presence.refresh(); id.value = otherMissionId; expect(read).toHaveBeenCalledOnce(); }
    if (change === "stop") { await presence.refresh(); expect(presence.snapshot.value?.missionId).toBe(missionId); }
    scope.stop(); expect(vi.getTimerCount()).toBe(0);
  });

  it("prevents a queued read from starting after stop, and retains a reusable live owner", async () => {
    vi.useFakeTimers(); const read = vi.fn(async () => result()), scope = effectScope();
    const presence = scope.run(() => useMissionPresence(ref(missionId), ref("jwt"), ref("u1"), read))!;
    const old = presence.refresh(); presence.stop(); await old; expect(read).not.toHaveBeenCalled();
    await presence.refresh(); expect(read).toHaveBeenCalledOnce(); scope.stop(); expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps exactly one poller when a snapshot-clear listener coalesces a new owner's read", async () => {
    vi.useFakeTimers(); const id = ref<string | null>(missionId), scope = effectScope();
    const read = vi.fn(async (_token: string, selected: string) => result(selected));
    const presence = scope.run(() => useMissionPresence(id, ref("jwt"), ref("u1"), read))!;
    await settle(); let reentered = false;
    const stopWatch = watch(presence.snapshot, value => { if (!value && !reentered) { reentered = true; void presence.refresh(); } }, { flush: "sync" });
    try {
      id.value = otherMissionId; await settle(); expect(read).toHaveBeenCalledTimes(2);
      expect(presence.snapshot.value?.missionId).toBe(otherMissionId); expect(vi.getTimerCount()).toBe(1);
      await vi.advanceTimersByTimeAsync(30_000); expect(read).toHaveBeenCalledTimes(3);
    } finally { stopWatch(); scope.stop(); } expect(vi.getTimerCount()).toBe(0);
  });

  it("coalesces a scheduled poll into a manually pending read without moving its deadline", async () => {
    vi.useFakeTimers(); const old = held<MissionPresence>(), read = vi.fn().mockResolvedValueOnce(result()).mockReturnValueOnce(old.promise);
    const scope = effectScope(), presence = scope.run(() => useMissionPresence(ref(missionId), ref("jwt"), ref("u1"), read))!;
    try {
      await settle(); await vi.advanceTimersByTimeAsync(25_000); const task = presence.refresh(); await settle();
      const signal = read.mock.calls[1]![2] as AbortSignal;
      await vi.advanceTimersByTimeAsync(5_000); expect(read).toHaveBeenCalledTimes(2); expect(signal.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(6_999); expect(signal.aborted).toBe(false); expect(presence.refresh()).toBe(task);
      await vi.advanceTimersByTimeAsync(1); await task; expect(signal.aborted).toBe(true); expect(presence.requester.value).toBe("unknown");
      expect(vi.getTimerCount()).toBe(1);
    } finally { scope.stop(); } expect(vi.getTimerCount()).toBe(0);
  });

  it("does not invoke obsolete setup after a synchronous clock observer switches mission", async () => {
    vi.useFakeTimers(); const id = ref<string | null>(missionId), read = vi.fn(async (_token: string, selected: string) => result(selected));
    const scope = effectScope(), presence = scope.run(() => useMissionPresence(id, ref("jwt"), ref("u1"), read))!;
    await settle(); const stopWatch = watch(presence.now, () => { id.value = otherMissionId; }, { flush: "sync" });
    try {
      vi.setSystemTime(Date.now() + 1_000); await presence.refresh(); await settle();
      expect(read).toHaveBeenCalledTimes(2); expect(read).toHaveBeenLastCalledWith("jwt", otherMissionId, expect.any(AbortSignal));
      expect(presence.snapshot.value?.missionId).toBe(otherMissionId); expect(vi.getTimerCount()).toBe(1);
    } finally { stopWatch(); scope.stop(); } expect(vi.getTimerCount()).toBe(0);
  });

  it("clears snapshot on periodic timeout and recovers only on the next scheduled poll", async () => {
    vi.useFakeTimers(); const old = held<MissionPresence>(), read = vi.fn().mockResolvedValueOnce(result()).mockReturnValueOnce(old.promise).mockResolvedValue(result());
    const scope = effectScope(), presence = scope.run(() => useMissionPresence(ref(missionId), ref("jwt"), ref("u1"), read))!;
    try {
      await settle(); await vi.advanceTimersByTimeAsync(30_000); expect(read).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(12_000); expect(presence.requester.value).toBe("unknown");
      await vi.advanceTimersByTimeAsync(17_999); expect(read).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(1); expect(read).toHaveBeenCalledTimes(3); expect(presence.snapshot.value?.missionId).toBe(missionId);
      old.resolve(result(otherMissionId)); await settle(); expect(presence.snapshot.value?.missionId).toBe(missionId);
    } finally { scope.stop(); } expect(vi.getTimerCount()).toBe(0);
  });
});
