import { effectScope, nextTick, ref, shallowRef } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { Mission } from "@shared/index";
import { listRescuerMissions, saveSuggestedMissionRoute } from "@/api/mission";
import { getMissionNavigationTarget, getMissionRouteChoices } from "@/api/mission-routing";
import { useMissionWorkspace } from "./use-mission-workspace";
vi.mock("@/api/mission", () => ({ listRescuerMissions: vi.fn(), saveSuggestedMissionRoute: vi.fn(), advanceRescuerMission: vi.fn(), cancelRescuerMission: vi.fn(), listRescuerCancellationReasons: vi.fn() }));
vi.mock("@/api/mission-routing", () => ({ getMissionNavigationTarget: vi.fn(), getMissionRouteChoices: vi.fn(), getMissionRoutePlan: vi.fn() }));
const owner = "11111111-1111-4111-8111-111111111111", id = "22222222-2222-4222-8222-222222222222";
const bearer = (sessionId = "session", sub = owner) => `e30.${btoa(JSON.stringify({ sub, sessionId }))}.fixture`;
const item = { id, rescuerId: owner, status: "pending" } as Mission;
const choice = { polyline: "_p~iF~ps|U_ulLnnqC_mqNvxq`@", distance_m: 1000, duration_s: 100 };
async function settle() { for (let i = 0; i < 8; i++) await nextTick(); }
function setup(token = bearer()) {
  const scope = effectScope(), options = { token: ref<string | null>(token), owner: ref<string | null>(owner), visible: ref(true),
    map: shallowRef({ easeTo: vi.fn() } as unknown as MapLibreMap), assignmentId: ref<string | null>(id), verified: ref(true),
    acceptedId: ref<string | null>(null), reducedMotion: ref(true), ensureSession: vi.fn(async () => {}) };
  const mission = scope.run(() => useMissionWorkspace(options))!;
  return { scope, options, mission };
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(listRescuerMissions).mockResolvedValue({ items: [item], total: 1, totalPages: 1 });
  vi.mocked(getMissionNavigationTarget).mockResolvedValue({ missionId: id, incident: { lat: 35.75, lon: 51.45 } });
  vi.mocked(getMissionRouteChoices).mockResolvedValue([choice, { ...choice, distance_m: 2000 }]);
  vi.mocked(saveSuggestedMissionRoute).mockResolvedValue();
  vi.stubGlobal("navigator", { geolocation: { getCurrentPosition: vi.fn((success: (position: { coords: object }) => void) => success({ coords: { latitude: 35.7, longitude: 51.4 } })),
    watchPosition: vi.fn(() => 7), clearWatch: vi.fn() } });
});
afterEach(() => vi.unstubAllGlobals());
describe("independent V2 mission coordinator", () => {
  it("loads only a matching owner/session and never requests GPS just to read the incident", async () => {
    const s = setup("opaque");
    try {
      await settle(); expect(listRescuerMissions).not.toHaveBeenCalled();
      s.options.token.value = bearer("session", "someone-else"); await settle(); expect(listRescuerMissions).not.toHaveBeenCalled();
      s.options.token.value = bearer(); await settle();
      expect(s.mission.authorizedId.value).toBe(id); expect(s.mission.canSearchWaypoint.value).toBe(true);
      expect(navigator.geolocation.getCurrentPosition).not.toHaveBeenCalled(); expect(navigator.geolocation.watchPosition).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });
  it("rolls alternative previews back without mutating stops, and commits only explicit acceptance", async () => {
    const s = setup();
    try {
      await settle(); s.mission.openRoute(); await s.mission.routing.findRoutes();
      s.mission.openSection("alternatives"); s.mission.preview(1); expect(s.mission.routing.selectedIndex.value).toBe(1);
      expect(s.mission.dismiss()).toBe(true); expect(s.mission.routing.selectedIndex.value).toBe(0);
      s.mission.openSection("alternatives"); s.mission.preview(1); s.mission.acceptAlternative(); expect(s.mission.routing.selectedIndex.value).toBe(1);
      s.mission.openSection("transport"); s.mission.confirmTransport("foot"); await settle(); expect(s.mission.routing.profile.value).toBe("foot");
    } finally { s.scope.stop(); }
  });
  it("keeps guidance across section visibility and same-session refresh, but tears it down on revocation", async () => {
    const s = setup();
    try {
      await settle(); await s.mission.routing.findRoutes(); expect(s.mission.startGuidance()).toBe(true);
      s.options.visible.value = false; await settle(); expect(s.mission.navigation.active.value).toBe(true);
      s.options.token.value = `${bearer()}.renewed`; await settle(); expect(s.mission.navigation.active.value).toBe(true);
      expect(s.mission.addSearchWaypoint(NaN, 51, id)).toBe(false); expect(s.mission.navigation.active.value).toBe(true);
      s.options.assignmentId.value = null; expect(s.mission.navigation.active.value).toBe(false);
      expect(navigator.geolocation.clearWatch).toHaveBeenCalledWith(7); expect(s.mission.routing.target.value).toBeNull();
    } finally { s.scope.stop(); }
  });
  it("rejects late private targets after assignment/session changes and after disposal", async () => {
    let resolve!: (value: Awaited<ReturnType<typeof getMissionNavigationTarget>>) => void;
    vi.mocked(getMissionNavigationTarget).mockImplementation(() => new Promise(done => { resolve = done; }));
    const s = setup(); await settle();
    s.options.verified.value = false;
    resolve({ missionId: id, incident: { lat: 35.75, lon: 51.45 } }); await settle();
    expect(s.mission.routing.target.value).toBeNull(); expect(s.mission.canSearchWaypoint.value).toBe(false);
    s.options.verified.value = true; await settle(); s.scope.stop();
    resolve({ missionId: id, incident: { lat: 35.75, lon: 51.45 } }); await settle();
    expect(s.mission.routing.target.value).toBeNull(); expect(s.mission.desk.activeMission.value).toBeNull();
  });
  it("uses explicit search consent to stop guidance and preserves fixed incident and six-stop limit", async () => {
    const s = setup();
    try {
      await settle(); await s.mission.routing.findRoutes(); s.mission.startGuidance();
      expect(s.mission.addSearchWaypoint(35.71, 51.41, "old-mission")).toBe(false); expect(s.mission.navigation.active.value).toBe(true);
      s.mission.picking.value = true;
      expect(s.mission.addSearchWaypoint(35.71, 51.41, id)).toBe(true); expect(s.mission.picking.value).toBe(false); expect(s.mission.navigation.active.value).toBe(false);
      for (let i = 0; i < 5; i++) expect(s.mission.addStop(35.71 + i / 100, 51.41)).toBe(true);
      expect(s.mission.addStop(35.8, 51.5)).toBe(false); expect(s.mission.routing.via.value).toHaveLength(6);
      s.mission.picking.value = true; s.mission.togglePick(); expect(s.mission.picking.value).toBe(false);
      expect(s.mission.routing.target.value?.incident).toEqual({ lat: 35.75, lon: 51.45 });
    } finally { s.scope.stop(); }
  });
});
