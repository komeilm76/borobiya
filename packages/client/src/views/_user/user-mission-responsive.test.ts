import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileStyle, parse } from "vue/compiler-sfc";

const view = readFileSync(new URL("./UserMissionView.vue", import.meta.url), "utf8");
const panel = readFileSync(new URL("../../components/mission/MissionLivePanel.vue", import.meta.url), "utf8");
const status = readFileSync(new URL("../../components/mission/MissionStatusPanel.vue", import.meta.url), "utf8");

describe("rescuer route phone controls (source-pinned; no Vue mount)", () => {
  it("reuses the map's separate transport chooser, changing the mission profile only on confirmation", () => {
    const transport = readFileSync(new URL("../../components/map/PointTransportChoicesSheet.vue", import.meta.url), "utf8");
    expect(view).toContain('<PointTransportChoicesSheet :mission-id="desk.activeMission.value.id" :mission-profile="routing.profile.value"');
    expect(view).toContain(":open=\"activeTool === 'route' && routeSection === 'transport'\" :show-search=\"false\"");
    expect(view).toContain('@confirm="confirmMissionTransport" @close="closeRouteSection()"');
    expect(view).toContain('!desk.activeMission.value || navigation.active.value ||');
    expect(view).toContain('!transportProfiles.some((option) => option.value === mode)) return;');
    expect(view).toContain('routing.selectProfile(mode);');
    expect(view).toContain('if (routing.from.value) void routing.findRoutes();'); // No GPS prompt before explicit route action.
    expect(transport).toContain('v-for="mode in transportOptions"');
    expect(transport).toContain('watch([() => props.open, () => props.api?.point.value ?? props.missionId]');
    expect(view).toContain('.mission-desk__workspace :deep(.point-transport-choices-shell) {\n    bottom: 0; z-index: 11;');
    expect(transport).toContain('.point-transport-choices-shell--mission .point-transport-choices.bb-map-navigation-card {');
  });

  it("states the actual mission outcome and keeps optional stops out of the primary route path", () => {
    expect(view).toContain('<h1>{{ missionHeadline }}</h1>');
    const cards = readFileSync(new URL("../../components/mission/MissionMapCards.vue", import.meta.url), "utf8");
    expect(cards).toContain('desk.cancellationNeedsRefresh.value');
    expect(cards).toContain('@click="desk.load()"');
    expect(status).not.toContain('desk.cancellationNeedsRefresh.value');
    expect(view).toContain('if (desk.error.value) return "وضعیت تازهٔ مأموریت تأیید نشد.";');
    expect(view).toContain('if (desk.activeMission.value) return "کمک در جریان است.";');
    expect(view).toContain('if (desk.loading.value) return "در حال بررسی مأموریت…";');
    expect(view).toContain('return "مأموریت فعالی ندارید.";');
    expect(view).toContain('<section v-if="routeSection === \'stops\'" class="mission-route__stops"');
    expect(view).toContain('function openStopsSection(): void {');
    const stopsStart = view.indexOf('<section v-if="routeSection === \'stops\'" class="mission-route__stops"');
    const editor = view.slice(stopsStart, view.indexOf('routeSection === \'alternatives\'" class="mission-route__preview-note"', stopsStart));
    expect(editor).toContain('class="mission-route__manual"');
    expect(editor).toContain('@click="addTypedWaypoint"');
    expect(editor).toContain('@click="routing.removeWaypoint(index)"');
    expect(editor).toContain('v-if="routing.via.value.length" class="mission-route__stop-list"');
    expect(editor).not.toContain('class="mission-route__step-control"');
    expect(view.indexOf('class="mission-route__step-control"')).toBeLessThan(stopsStart);
    expect(view).toContain('.mission-route__stop-list { flex: 0 1 auto; min-height: 0; max-height: min(14rem, 24dvh); overflow-y: auto;');
    expect(view).toContain('routeSection === \'transport\'');
    expect(view).toContain('routeSection === \'alternatives\'');
    expect(view).toContain('@click="acceptAlternative"');
    expect(view).toContain('@click="routeDeleteConfirmOpen = true"');
  });

  it("keeps mission cancellation actions reachable on narrow and short screens", () => {
    const phone = view.split("@media(max-width: 599px) {")[1]!.split("@media(max-width: 480px)")[0]!;
    expect(view).toContain('<v-dialog :model-value="desk.cancellationOpen.value" max-width="510" scrollable');
    expect(view).toContain('<v-card-actions class="mission-cancel-actions">');
    expect(phone).toContain('.mission-cancel-actions { flex-direction: column; align-items: stretch; gap: 8px; }');
    expect(phone).toContain('.mission-cancel-actions :deep(.v-spacer) { display: none; }');
    expect(phone).toContain('.mission-cancel-actions :deep(.v-btn) { width: 100%; min-width: 0; min-height: 44px; height: auto; margin: 0; }');
    expect(phone).toContain('.mission-cancel-actions :deep(.v-btn__content) { white-space: normal; text-align: center; }');
    expect(view).toContain(':disabled="!desk.canCancel.value" @click="desk.confirmCancellation()"');
  });

  it("adapts personal-map camera recovery to the private mission map without importing personal-map tools", () => {
    expect(view).toContain('class="mission-desk__map-focus" :class="{ \'mission-desk__map-focus--pair\': routing.visible.value && !!routing.target.value }"');
    expect(view).toContain('role="group" aria-label="کنترل‌های نمای نقشهٔ مأموریت"');
    expect(view).toContain('v-show="!pickingWaypoint && activeTool !== \'status\' && activeTool !== \'team\'"');
    expect(view).toContain('aria-label="نمایش محل حادثه و مسیر مأموریت"');
    expect(view).toContain('routing.selectedRoute.value ? routeSnapshot.value.bounds : null');
    expect(view).toContain('if (!navigation.active.value && !pickingWaypoint.value) frameMissionRoute();');
    expect(view).toContain('map.on("movestart", onMissionMapMove);');
    expect(view).toContain('map.off("movestart", onMissionMapMove);');
    expect(view).toContain('if (props.visible && event.originalEvent) pauseGuidanceFollow();');
    expect(view).toContain('if (props.visible && followingGps.value) routeMap?.easeTo(camera);');
    expect(view).toContain('followingGps.value = true; // Never carry a paused camera into another mission/watch.');
    expect(view).toContain('navigation.recenter(); // A fresh fix recenters now; otherwise await the next GPS sample.');
    expect(view).toContain('color: followingGps.value ? "primary" : "warning"');
    expect(view).toContain('@click="navigation.active.value ? resumeGuidanceFollow() : emit(\'focus-own\')"');
    expect(view).toContain('label: props.ownRecenterLabel');
    expect(view).toContain('دنبال‌کردن نقشه متوقف است');
    expect(view).toContain("followingGps ? 'دوربین نقشه موقعیت شما را دنبال می‌کند؛ مسیر را با محیط واقعی تطبیق دهید.' : 'دوربین روی نمای انتخابی شماست؛ برای دنبال‌کردن دوبارهٔ GPS، دکمهٔ موقعیت را بزنید.'");
    expect(view).toContain(':aria-pressed="navigation.active.value ? followingGps : undefined" :disabled="!mapReady"');
    expect(view).toContain('@camera-selected="pauseGuidanceFollow"');
    expect(panel).toContain('if (userInitiated) {');
    expect(panel).toContain('emit("camera-selected"); // Preserve this explicit view against GPS follow.');
    expect(view).not.toContain('useOwnMapPosition'); // Never activate personal sharing or its watcher.
    expect(view).not.toContain('usePlaceSearch');
    expect(view).not.toContain('useMapHistory');
  });

  it("gives the active mission a genuine full-bleed map, with compact closable overlay tools", () => {
    const app = readFileSync(new URL("../../App.vue", import.meta.url), "utf8");
    const shell = readFileSync(new URL("../../styles/tailwind.css", import.meta.url), "utf8");
    expect(app).toContain('route.name === "user-map" || route.name === "user-mission"');
    expect(app).toContain("'app-shell--map': isMapRoute");
    expect(app).toContain('<MapSidebar\n      v-if="isMapRoute"');
    expect(shell).toContain('.app-shell--map .app-main {');
    expect(shell).toContain('.app-shell--map .app-footer { display: none; }');
    expect(view).toContain("height: 100dvh; min-height: 0; padding: 0; overflow: hidden;");
    expect(view).toContain('.mission-desk:not(.mission-desk--active) { position: relative; height: 100dvh; min-height: 0; padding: 0; overflow: hidden; }');
    expect(view).toContain('watch(() => routing.error.value, (routeError) => {');
    expect(view).toContain('routeError && !activeTool.value && desk.activeMission.value && !desk.terminalHold.value');
    expect(view).not.toContain('watch(() => [routing.error.value, navigation.error.value]');
    expect(view).toContain('activeTool !== \'route\' && (routing.error.value || navigation.error.value || routeSaveWarning)');
    expect(view).toContain('aria-label="بستن هشدار راهبری"');
    expect(view).toContain('<MissionStatusPanel v-if="activeTool === \'status\'" :desk="desk" :visible="visible"');
    expect(status).toContain('id="mission-status-panel"');
    expect(view).toContain('@close="closeTool(\'status\')" />');
    expect(view).toContain('v-show="routing.visible.value && activeTool === \'route\' && routeSection !== \'transport\'" id="mission-route-panel"');
    expect(view).toContain(':room-open="activeTool === \'team\'"');
    expect(view).toContain('const activeTool = ref<"status" | "route" | "team" | null>(null);');
    expect(view).toContain('class="mission-desk__header-actions"');
    expect(view).toContain('id="mission-tool-status" class="mission-desk__info-action"');
    expect(view).toContain('function dismissTool(): void {');
    expect(view).toContain('activeTool.value = pickingWaypoint.value ? null : "route";');
    expect(view).toContain('if (!navigation.start()) return;');
    expect(view).toContain('closeTool("route");');
    expect(view).toContain('saveSuggestedMissionRoute(token, missionId, {');
    expect(view).not.toContain('scrollIntoView(');
    expect(view).not.toContain("<MapCanvas");
    expect(view).toContain('<div v-if="desk.activeMission.value" id="mission-workspace"');
    expect(view.match(/<MapCanvas\b/g)).toBeNull(); // The map workspace owns the only canvas.
    expect(panel.match(/<MapCanvas\b/g)).toHaveLength(1);
    expect(panel.indexOf('<slot name="route-planner"')).toBeGreaterThan(panel.indexOf('<MapCanvas'));
    expect(panel).toContain('externalCanvas?: boolean; externalMap?: MapLibreMap | null;');
    expect(panel).toContain('v-show="!fullscreen || roomOpen"');
    expect(panel).toContain('v-if="!fullscreen && live.error.value"');
    expect(panel).toContain('class="live-panel__room-heading"');
    expect(panel).toContain('@click="live.startSharing()"');
    expect(panel).toContain('.live-panel--fullscreen .live-panel__map :deep(.map-canvas)');
    expect(panel).toContain('height: 100%; min-height: 0; border-radius: 0;');
    expect(view).toContain('routing.findRoutes(true)');
    expect(view).toContain('if (!routing.addWaypoint({ lat, lon }))');
    expect(view).toContain('missionMapCamera(incident, routing.from.value, routing.via.value,');
    expect(view).toContain('@update:model-value="focusRouteStep(Number($event))"');
    expect(view).toContain('missionRouteStop(incident, routing.from.value, routing.via.value,');
    expect(view).toContain('highlightRouteStop();');
    expect(view).toContain(':disabled="navigation.active.value"');
    expect(view).toContain('if (waypointPickMode.value !== "direct") return;');
    expect(view).toContain('addPickedWaypoint(event.lngLat.lat, event.lngLat.lng);');
    expect(view).toContain('if (!routing.addWaypoint({ lat, lon: normalizedLon }))');
    expect(view).toContain('addPickedWaypoint(point.lat, point.lon);');
    expect(view).toContain('id="mission-cancel-waypoint"');
    expect(view).toContain('pickingWaypoint.value ? "mission-cancel-waypoint" : "mission-route-panel"');
    expect(view).toContain('@sharing-change="teamSharing = $event"');
    expect(view).toContain('id="mission-tool-team" class="mission-desk__team-action" icon="mdi-account-group-outline"');
    expect(view).toContain('aria-controls="mission-team-panel" :aria-expanded="false"');
    expect(view).toContain('<template #team>');
    expect(view).not.toContain('mission-desk__dock-sharing');
    expect(view).not.toContain('اشتراک روشن');
    const actions = view.slice(view.indexOf('<div class="mission-desk__header-actions">'), view.indexOf('</div>', view.indexOf('<div class="mission-desk__header-actions">')));
    expect(actions).toContain('mission-tool-route');
    expect(actions).toContain('mission-tool-team');
    expect(actions.indexOf('mission-tool-route')).toBeGreaterThan(actions.indexOf('mission-tool-team'));
    expect(view).not.toContain('mission-desk__dock');
    expect(panel).toContain('watch(() => props.fullscreen ? Boolean(missionShare.mission?.id === props.mission.id && missionShare.sharing)');
    expect(panel).toContain('requesterShare.isSharingMission(props.mission.id)');
    expect(panel).toContain('v-if="!fullscreen && isAdmin" class="live-panel__privacy"');
    expect(panel).toContain('aria-label="بستن پنل اعضای مأموریت"');
    expect(panel).toContain('watch(live.endedMissionId, (id) => { if (id) emit("mission-ended", id); }');
    expect(view).toContain('@mission-ended="onMissionEnded"');
    expect(view).toContain('desk.markTerminalEvent(id);');
    expect(view).toContain('closeRoutes(); // Revoke GPS guidance and private incident overlays immediately.');
    expect(view).toContain('void desk.load(); // A socket event is a signal to verify');
    expect(view).toContain('routing.clearPlan();');
    expect(view).toContain('v-if="desk.terminalHold.value"');
    expect(view).toContain('!routing.target.value || routing.targetLoading.value');
    for (const [source, filename] of [[view, "UserMissionView.vue"], [panel, "MissionLivePanel.vue"]] as const) {
      const { descriptor } = parse(source, { filename });
      const style = compileStyle({ source: descriptor.styles[0]!.content, filename, id: "data-v-mission-map", scoped: true });
      expect(style.errors).toEqual([]);
      expect(style.code).toContain(filename === "UserMissionView.vue" ? "100dvh" : ".live-panel--fullscreen");
    }
  });
});
