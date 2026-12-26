import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const app = readFileSync(new URL("../../App.vue", import.meta.url), "utf8");
const panel = readFileSync(new URL("./MissionLivePanel.vue", import.meta.url), "utf8");
const mission = readFileSync(new URL("../../views/_user/UserMissionView.vue", import.meta.url), "utf8");
const store = readFileSync(new URL("../../stores/rescuer-mission-share.ts", import.meta.url), "utf8");

// Source-pinned UI wiring, never mount Vue SFCs (docs/TASKS.md).
describe("participant automatic mission share and independent general share button", () => {
  it("starts the app-scoped publisher on confirmed acceptance, not only on the mission page", () => {
    expect(app).toContain("useAppActivityStores(auth, pinia)");
    expect(app).toContain("watch(() => proposalInbox.value?.acceptedMissionId ?? null, (id) => {");
    const activityLoader = readFileSync(new URL("../../composables/use-app-activity-stores.ts", import.meta.url), "utf8");
    expect(activityLoader).toContain('import("@/stores/proposal-inbox")');
    expect(activityLoader).toContain('import("@/stores/rescuer-mission-share")');
    expect(activityLoader).toContain('import("@/stores/requester-mission-share")');
    expect(store).toContain('defineStore("rescuer-mission-share"');
    expect(store).toContain("auth.user?.role === \"user\"");
    expect(panel).toContain('v-if="!fullscreen && isAdmin" class="live-panel__privacy"');
    expect(panel).toContain('v-if="!fullscreen && !isAdmin"');
    expect(panel).not.toContain('v-if="canPublish"');
    expect(activityLoader).toContain("requesterShare: requesterModule.useRequesterMissionShareStore");
    expect(panel).toContain('requesterShare.isSharingMission(props.mission.id)');
    expect(panel).toContain("missionShare.mission?.id === props.mission.id && missionShare.sharing");
    expect(mission).toContain('@sharing-change="teamSharing = $event"');
    expect(mission).not.toContain("@click=\"live.stopSharing()\"");
  });
  it("records only verified activities without a manual broadcast control", () => {
    expect(app).toContain('store?.setAutomatic("mission", active)');
    expect(app).toContain('store?.setAutomatic("navigation", active)');
    expect(app).toContain('const store = createStore(pinia);');
    expect(app).toContain('broadcast.value = store;');
    expect(app).toContain('mapTripSession.endForMission()');
    expect(app).not.toContain('@click="broadcast.toggle()"');
    expect(app).not.toContain('class="app-general-share"');
    expect(app).toContain('missionShare?.statusError || missionShare?.gpsError');
  });
});
