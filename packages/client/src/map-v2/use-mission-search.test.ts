import { effectScope, ref } from "vue";
import { describe, expect, it, vi } from "vitest";
import type { GeocodeResult } from "@shared/index";
import { useMissionSearch } from "./use-mission-search";
const place = { lat: 35.7, lon: 51.4, name: "Park", placeId: "1", address: "Tehran" } as GeocodeResult;
function setup(activate = async () => true) {
  const scope = effectScope(), session = ref<string | null>("session"), missionId = ref<string | null>("mission"), verified = ref(true);
  const addWaypoint = vi.fn(() => true);
  const search = scope.run(() => useMissionSearch({ session, missionId, verified, activate, addWaypoint }))!;
  return { scope, session, missionId, verified, addWaypoint, search };
}
describe("assignment-scoped mission stop consent", () => {
  it("requires explicit confirmation, copies the selected point and never supplies an incident replacement", async () => {
    const state = setup();
    try {
      expect(await state.search.confirm()).toBe(false);
      const original = { ...place }; expect(state.search.propose(original)).toBe(true);
      original.lat = 40;
      expect(state.addWaypoint).not.toHaveBeenCalled();
      expect(await state.search.confirm()).toBe(true);
      expect(state.addWaypoint).toHaveBeenCalledExactlyOnceWith(35.7, 51.4);
      expect(state.search.pending.value).toBeNull();
      expect(await state.search.confirm()).toBe(false);
    } finally { state.scope.stop(); }
  });
  for (const boundary of ["missionId", "session", "verified", "cancel", "dispose"] as const) {
    it(`revokes in-flight confirmation on ${boundary}`, async () => {
      let release!: (value: boolean) => void;
      const state = setup(() => new Promise<boolean>(resolve => { release = resolve; }));
      try {
        state.search.propose(place); const result = state.search.confirm();
        expect(await state.search.confirm()).toBe(false); // Double submit does not add twice.
        if (boundary === "cancel") state.search.cancel();
        else if (boundary === "dispose") state.scope.stop();
        else if (boundary === "verified") state.verified.value = false;
        else state[boundary].value = "replacement";
        release(true); expect(await result).toBe(false);
        expect(state.addWaypoint).not.toHaveBeenCalled(); expect(state.search.pending.value).toBeNull();
        if (boundary === "dispose") expect(state.search.propose(place)).toBe(false);
      } finally { state.scope.stop(); }
    });
  }
  it("retains consent with actionable failure, and rejects invalid or unauthorized proposals", async () => {
    const state = setup();
    try {
      expect(state.search.propose({ ...place, lon: 181 })).toBe(false);
      state.verified.value = false; expect(state.search.propose(place)).toBe(false);
      state.verified.value = true; state.search.propose(place); state.addWaypoint.mockReturnValue(false);
      expect(await state.search.confirm()).toBe(false); expect(state.search.error.value).toContain("۶");
      expect(state.search.busy.value).toBe(false); expect(state.search.pending.value).not.toBeNull();
    } finally { state.scope.stop(); }
  });
  it("reports a not-yet-ready mission instead of silently dropping consent", async () => {
    const state = setup(async () => false);
    try {
      state.search.propose(place); expect(await state.search.confirm()).toBe(false);
      expect(state.search.error.value).toContain("آماده نیست"); expect(state.addWaypoint).not.toHaveBeenCalled();
    } finally { state.scope.stop(); }
  });
});
