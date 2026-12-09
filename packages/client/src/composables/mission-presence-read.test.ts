import { effectScope, ref } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerAccessTokenRefresher } from "../api/http";
import { useMissionPresence } from "./use-mission-presence";

const id = "11111111-1111-4111-8111-111111111111";
const payload = { missionId: id, requester: { online: true, lastSeenAt: "2026-12-06T00:00:00Z" }, rescuer: { online: true, lastSeenAt: "2026-12-06T00:00:00Z" } };
function held<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(yes => { resolve = yes; }); return { promise, resolve }; }
let scope = effectScope();
function create() { return scope.run(() => useMissionPresence(ref(id), ref("token"), ref(id)))!; }
beforeEach(() => { scope = effectScope(); vi.useFakeTimers(); });
afterEach(() => { scope.stop(); registerAccessTokenRefresher(null); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("bounded presence through the real private adapter", () => {
  it("includes held JSON in the original budget, forwards no-store and permits a fresh retry", async () => {
    const body = held<unknown>(); let signal!: AbortSignal;
    const fetcher = vi.fn(async (_url: string, init?: RequestInit) => { signal = init!.signal!; return { ok: true, status: 200, json: () => body.promise }; });
    vi.stubGlobal("fetch", fetcher); const presence = create(), task = presence.refresh();
    await vi.advanceTimersByTimeAsync(11_999); expect(signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1); await task; expect(signal.aborted).toBe(true); expect(presence.snapshot.value).toBeNull();
    fetcher.mockImplementationOnce(async () => new Response(JSON.stringify(payload))); await presence.refresh();
    body.resolve({ ...payload, missionId: "22222222-2222-4222-8222-222222222222" }); await vi.advanceTimersByTimeAsync(0);
    expect(presence.snapshot.value?.missionId).toBe(id); expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[0]![0]).toBe(`/api/_user/sos/missions/${id}/presence`);
    expect(fetcher.mock.calls[0]![1]).toMatchObject({ cache: "no-store", credentials: "same-origin" });
    expect(new Headers(fetcher.mock.calls[0]![1]?.headers).get("authorization")).toBe("Bearer token");
    expect(vi.getTimerCount()).toBe(1);
  });

  it("uses the same deadline across 401 recovery and a retried body", async () => {
    const auth = held<string>(), body = held<unknown>(); registerAccessTokenRefresher(() => auth.promise);
    const fetcher = vi.fn().mockResolvedValueOnce(new Response("{}", { status: 401 }))
      .mockResolvedValueOnce({ ok: true, status: 200, json: () => body.promise }); vi.stubGlobal("fetch", fetcher);
    const presence = create(), task = presence.refresh(); await vi.advanceTimersByTimeAsync(11_000);
    auth.resolve("rotated"); await vi.advanceTimersByTimeAsync(0); expect(fetcher).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1_000); await task; expect(presence.snapshot.value).toBeNull();
    body.resolve(payload); await vi.advanceTimersByTimeAsync(0); expect(presence.snapshot.value).toBeNull(); expect(vi.getTimerCount()).toBe(1);
  });

  it("does not continue obsolete auth recovery after disposal or allow retained refresh", async () => {
    const auth = held<string>(); registerAccessTokenRefresher(() => auth.promise);
    const fetcher = vi.fn(async () => new Response("{}", { status: 401 })); vi.stubGlobal("fetch", fetcher);
    const presence = create(), task = presence.refresh(); await vi.advanceTimersByTimeAsync(0); scope.stop(); await task;
    auth.resolve("rotated"); await vi.advanceTimersByTimeAsync(0); await presence.refresh();
    expect(fetcher).toHaveBeenCalledOnce(); expect(presence.snapshot.value).toBeNull(); expect(vi.getTimerCount()).toBe(0);
  });

  it("rejects malformed replies to unknown and cleans its budget before valid retry", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response("{}"))
      .mockResolvedValueOnce(new Response(JSON.stringify(payload))); vi.stubGlobal("fetch", fetcher);
    const presence = create(); await presence.refresh(); expect(presence.snapshot.value).toBeNull(); expect(vi.getTimerCount()).toBe(1);
    await presence.refresh(); expect(presence.snapshot.value?.missionId).toBe(id); expect(vi.getTimerCount()).toBe(1);
  });
});
