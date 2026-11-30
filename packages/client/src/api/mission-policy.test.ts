import { afterEach, describe, expect, it, vi } from "vitest";
import { getMissionLocationPolicy, putMissionLocationPolicy } from "./mission";

const missionId = "30000000-0000-4000-8000-000000000003";
const requesterId = "40000000-0000-4000-8000-000000000004";
const rescuerId = "50000000-0000-4000-8000-000000000005";
const initial = {
  rescuerVisibleToRequester: true, requesterVisibleToRescuer: false,
  adminVisibleToRequester: false, adminVisibleToRescuer: false
};
const flags = Object.keys(initial).sort();
const url = `/api/_user/missions/${missionId}/location-policy`;

afterEach(() => vi.unstubAllGlobals());

describe("admin mission location policy round trip", () => {
  it("accepts member IDs on GET but returns only the four editable visibility switches", async () => {
    const fetcher = vi.fn(async () => Response.json({ requesterId, rescuerId, ...initial }));
    vi.stubGlobal("fetch", fetcher);
    expect(await getMissionLocationPolicy("admin-token", missionId)).toEqual(initial);
    const [path, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(path).toBe(url);
    expect(init.cache).toBe("no-store");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer admin-token");
  });

  it("sends only those switches on PUT; the server rejects member IDs as extra fields", async () => {
    const updated = { ...initial, rescuerVisibleToRequester: false, adminVisibleToRescuer: true };
    const fetcher = vi.fn(async (_path: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "GET") return Response.json({ requesterId, rescuerId, ...initial });
      const body = JSON.parse(init?.body as string) as Record<string, unknown>;
      if (JSON.stringify(Object.keys(body).sort()) !== JSON.stringify(flags)) {
        return Response.json({ error: true, code: "VALIDATION_ERROR", message: "Invalid location policy." }, { status: 400 });
      }
      return Response.json(updated);
    });
    vi.stubGlobal("fetch", fetcher);
    const draft = { ...await getMissionLocationPolicy("admin-token", missionId), ...updated };
    expect(await putMissionLocationPolicy("admin-token", missionId, draft)).toEqual(updated);
    const [path, init] = fetcher.mock.calls[1] as unknown as [string, RequestInit];
    expect(path).toBe(url);
    expect(init.method).toBe("PUT");
    expect(init.cache).toBe("no-store");
    expect(init.credentials).toBe("same-origin");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer admin-token");
    expect(JSON.parse(init.body as string)).toEqual(updated);
  });

  it("does not report success if the server rejects a valid policy update", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      error: true, code: "MISSION_NOT_FOUND", message: "Mission not found."
    }, { status: 404 })));
    await expect(putMissionLocationPolicy("admin-token", missionId, initial)).rejects.toMatchObject({
      status: 404, code: "MISSION_NOT_FOUND"
    });
  });
});
