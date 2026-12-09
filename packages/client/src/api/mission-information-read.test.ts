import { afterEach, describe, expect, it, vi } from "vitest";
import { getMissionBrief, listRescuerCancellationReasons } from "./mission";
import { getSosPhotoSrc } from "./admin-sos";
import { MISSION_INFORMATION_DEADLINE_MS as deadline } from "./mission-information-read";
import { registerAccessTokenRefresher } from "./http";
const id = "11111111-1111-4111-8111-111111111111";
const brief = { missionId: id, sosRequestId: id, requesterName: "requester", incidentTypeName: "حادثه", description: "شرح حادثه",
  incident: { lat: 35.7, lon: 51.4 }, hasPhoto: true };
const access = { url: "/uploads/test.png?ticket=new", expiresAt: "2026-12-06T12:01:00.000Z" };
function held<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(yes => { resolve = yes; }); return { promise, resolve }; }
afterEach(() => { registerAccessTokenRefresher(null); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
for (const kind of ["brief", "photo", "reasons"] as const) {
  const read = (signal?: AbortSignal) => kind === "brief" ? getMissionBrief("token", id, signal) : kind === "photo" ? getSosPhotoSrc(id, "token", signal) : listRescuerCancellationReasons("token", signal);
  const payload = kind === "brief" ? brief : kind === "photo" ? access : [{ id, type: "rescuer", key: "other", label: "Other", labelFa: "سایر", requiresCustomText: true, isActive: true }];
  describe(`bounded ${kind} metadata adapter`, () => {
    it("bounds ignored-abort headers, ignores a late result and permits a fresh retry", async () => {
      vi.useFakeTimers(); const pending = held<Response>(); let signal!: AbortSignal;
      const fetcher = vi.fn((_url: string, init?: RequestInit) => { signal = init!.signal!; return pending.promise; }); vi.stubGlobal("fetch", fetcher);
      const request = read(); const rejected = expect(request).rejects.toThrow("MISSION_INFORMATION_UNAVAILABLE");
      await vi.advanceTimersByTimeAsync(deadline - 1); expect(signal.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1); await rejected; expect(signal.aborted).toBe(true); expect(vi.getTimerCount()).toBe(0);
      pending.resolve(new Response(JSON.stringify(payload))); await Promise.resolve();
      fetcher.mockImplementationOnce(async () => new Response(JSON.stringify(payload)));
      await expect(read()).resolves.toBeDefined(); expect(fetcher).toHaveBeenCalledTimes(2); expect(vi.getTimerCount()).toBe(0);
    });
    it("includes an ignored-abort JSON body in the same budget", async () => {
      vi.useFakeTimers(); const body = held<unknown>();
      vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: () => body.promise })));
      const request = read(), rejected = expect(request).rejects.toThrow("MISSION_INFORMATION_UNAVAILABLE");
      await vi.advanceTimersByTimeAsync(deadline); await rejected; body.resolve(payload); await Promise.resolve(); expect(vi.getTimerCount()).toBe(0);
    });
    it("uses one budget across auth recovery and a retried body", async () => {
      vi.useFakeTimers(); const refresh = held<string>(), body = held<unknown>();
      registerAccessTokenRefresher(() => refresh.promise);
      const fetcher = vi.fn().mockResolvedValueOnce(new Response("{}", { status: 401 }))
        .mockResolvedValueOnce({ ok: true, status: 200, json: () => body.promise }); vi.stubGlobal("fetch", fetcher);
      const request = read(), rejected = expect(request).rejects.toThrow("MISSION_INFORMATION_UNAVAILABLE");
      await vi.advanceTimersByTimeAsync(deadline - 1_000); refresh.resolve("rotated"); await vi.advanceTimersByTimeAsync(0);
      expect(fetcher).toHaveBeenCalledTimes(2); await vi.advanceTimersByTimeAsync(1_000); await rejected;
      body.resolve(payload); expect(vi.getTimerCount()).toBe(0);
    });
    it("settles caller cancellation even if the body ignores abort, clearing timer/listener", async () => {
      vi.useFakeTimers(); const body = held<unknown>(), caller = new AbortController();
      const remove = vi.spyOn(caller.signal, "removeEventListener"); let signal!: AbortSignal;
      vi.stubGlobal("fetch", vi.fn(async (_url, init) => { signal = init.signal; return { ok: true, status: 200, json: () => body.promise }; }));
      const request = read(caller.signal), rejected = expect(request).rejects.toMatchObject({ name: "AbortError" });
      await vi.advanceTimersByTimeAsync(0); caller.abort(); await rejected;
      expect(signal.aborted).toBe(true); expect(remove).toHaveBeenCalled(); expect(vi.getTimerCount()).toBe(0); body.resolve(payload);
    });
    it("does not start a pre-aborted request and cleans up success/schema failure", async () => {
      vi.useFakeTimers(); const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(payload))); vi.stubGlobal("fetch", fetcher);
      const caller = new AbortController(); caller.abort(); await expect(read(caller.signal)).rejects.toMatchObject({ name: "AbortError" });
      expect(fetcher).not.toHaveBeenCalled(); await read(); expect(vi.getTimerCount()).toBe(0);
      expect(fetcher.mock.calls[0]![1]).toMatchObject({ cache: "no-store", credentials: "same-origin" });
      fetcher.mockImplementationOnce(async () => new Response("{}")); await expect(read()).rejects.toThrow(); expect(vi.getTimerCount()).toBe(0);
    });
    it("does not retry a timed-out read after held auth recovery finally completes", async () => {
      vi.useFakeTimers(); const refresh = held<string>(); registerAccessTokenRefresher(() => refresh.promise);
      const fetcher = vi.fn(async () => new Response("{}", { status: 401 })); vi.stubGlobal("fetch", fetcher);
      const request = read(), rejected = expect(request).rejects.toThrow("MISSION_INFORMATION_UNAVAILABLE");
      await vi.advanceTimersByTimeAsync(deadline); await rejected; refresh.resolve("rotated"); await vi.advanceTimersByTimeAsync(0);
      expect(fetcher).toHaveBeenCalledOnce(); expect(vi.getTimerCount()).toBe(0);
    });
  });
}

it("does not cancel shared auth recovery needed by a later independent read", async () => {
  vi.useFakeTimers(); const refresh = held<string>(); registerAccessTokenRefresher(() => refresh.promise);
  const fetcher = vi.fn(async (_url: string, init?: RequestInit) =>
    new Headers(init?.headers).get("authorization") === "Bearer rotated" ? new Response(JSON.stringify(access)) : new Response("{}", { status: 401 }));
  vi.stubGlobal("fetch", fetcher);
  const first = getMissionBrief("token", id), rejected = expect(first).rejects.toThrow("MISSION_INFORMATION_UNAVAILABLE");
  await vi.advanceTimersByTimeAsync(6_000);
  const second = getSosPhotoSrc(id, "token");
  await vi.advanceTimersByTimeAsync(6_000); await rejected;
  refresh.resolve("rotated"); await expect(second).resolves.toBe(`/api${access.url}`);
  expect(fetcher).toHaveBeenCalledTimes(3); expect(vi.getTimerCount()).toBe(0);
});
