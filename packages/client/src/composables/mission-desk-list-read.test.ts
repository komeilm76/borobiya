import { effectScope, ref } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerAccessTokenRefresher } from "../api/http";
import { useMissionDesk } from "./use-mission-desk";

const owner = "11111111-1111-4111-8111-111111111111";
const emptyPage = { items: [], total: 0, totalPages: 0, page: 1, limit: 20 };
function held<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(yes => { resolve = yes; }); return { promise, resolve }; }
let scope = effectScope();
function desk() { return scope.run(() => useMissionDesk(ref("token"), ref(owner)))!; }
beforeEach(() => { scope = effectScope(); vi.useFakeTimers(); });
afterEach(() => { scope.stop(); registerAccessTokenRefresher(null); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("mission desk whole-read budget through the real list adapter", () => {
  it("bounds a held JSON body, passes cancellation/no-store and retries with a clean budget", async () => {
    const body = held<unknown>(); let signal!: AbortSignal;
    const fetcher = vi.fn(async (_url: string, init?: RequestInit) => { signal = init!.signal!; return { ok: true, status: 200, json: () => body.promise }; });
    vi.stubGlobal("fetch", fetcher); const api = desk(), first = api.load();
    await vi.advanceTimersByTimeAsync(11_999); expect(api.loading.value).toBe(true); expect(signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1); await first;
    expect(signal.aborted).toBe(true); expect(api.error.value).toBeTruthy(); expect(api.canAdvance.value).toBe(false); expect(vi.getTimerCount()).toBe(0);
    body.resolve(emptyPage); await vi.advanceTimersByTimeAsync(0); expect(api.error.value).toBeTruthy();
    fetcher.mockImplementationOnce(async () => new Response(JSON.stringify(emptyPage)));
    await api.load(); expect(api.error.value).toBeNull(); expect(vi.getTimerCount()).toBe(0);
    expect(fetcher).toHaveBeenCalledTimes(2); expect(fetcher.mock.calls[0]![0]).toContain("role=rescuer&page=1&limit=20");
    expect(fetcher.mock.calls[0]![1]).toMatchObject({ cache: "no-store", credentials: "same-origin" });
  });

  it("shares the original budget across session recovery, HTTP auth recovery and the retried response body", async () => {
    const session = held<void>(), refresh = held<string>(), body = held<unknown>();
    registerAccessTokenRefresher(() => refresh.promise);
    const fetcher = vi.fn().mockResolvedValueOnce(new Response("{}", { status: 401 }))
      .mockResolvedValueOnce({ ok: true, status: 200, json: () => body.promise }); vi.stubGlobal("fetch", fetcher);
    const api = scope.run(() => useMissionDesk(ref("token"), ref(owner), () => session.promise))!;
    const first = api.load(); await vi.advanceTimersByTimeAsync(5_000); expect(fetcher).not.toHaveBeenCalled();
    session.resolve(); await vi.advanceTimersByTimeAsync(5_000); refresh.resolve("rotated"); await vi.advanceTimersByTimeAsync(0);
    expect(fetcher).toHaveBeenCalledTimes(2); await vi.advanceTimersByTimeAsync(1_999); expect(api.loading.value).toBe(true);
    await vi.advanceTimersByTimeAsync(1); await first; expect(api.error.value).toBeTruthy(); expect(api.loading.value).toBe(false);
    body.resolve(emptyPage); await vi.advanceTimersByTimeAsync(0); expect(api.error.value).toBeTruthy(); expect(vi.getTimerCount()).toBe(0);
  });

  it("never retries obsolete HTTP auth recovery after reset", async () => {
    const refresh = held<string>(); registerAccessTokenRefresher(() => refresh.promise);
    const fetcher = vi.fn(async () => new Response("{}", { status: 401 })); vi.stubGlobal("fetch", fetcher);
    const api = desk(), first = api.load(); await vi.advanceTimersByTimeAsync(0); expect(fetcher).toHaveBeenCalledOnce();
    api.reset(); await first; refresh.resolve("rotated"); await vi.advanceTimersByTimeAsync(0);
    expect(fetcher).toHaveBeenCalledOnce(); expect(api.missions.value).toEqual([]); expect(api.error.value).toBeNull(); expect(vi.getTimerCount()).toBe(0);
  });

  it("reports schema failure as a locked read and cleans up before a valid explicit retry", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response("{}"))
      .mockResolvedValueOnce(new Response(JSON.stringify(emptyPage))); vi.stubGlobal("fetch", fetcher);
    const api = desk(); await api.load(); expect(api.error.value).toBeTruthy(); expect(api.loading.value).toBe(false); expect(vi.getTimerCount()).toBe(0);
    await api.load(); expect(api.error.value).toBeNull(); expect(api.missions.value).toEqual([]); expect(vi.getTimerCount()).toBe(0);
  });
});
