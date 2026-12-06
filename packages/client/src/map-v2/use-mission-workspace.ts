import { computed, nextTick, onScopeDispose, ref, watch, type Ref } from "vue";
import type { Map as MapLibreMap } from "maplibre-gl";
import { useMissionDesk } from "@/composables/use-mission-desk";
import { useMissionRoutes } from "@/composables/use-mission-routes";
import { useRouteNavigation } from "@/composables/use-route-navigation";
import { accountSessionKey, decodeAccessTokenClaims } from "@/composables/device-identity";
import { createMissionRouteWorkspace } from "@/mission/route-workspace";
import { saveSuggestedMissionRoute } from "@/api/mission";
import type { TransportProfile } from "@/api/mission-routing";
import { incidentDistanceMetres } from "@/mission/incident-distance";

export const missionSteps = [
  { status: "pending", label: "پذیرفته شده" }, { status: "on_the_way", label: "در راه" },
  { status: "arrived", label: "رسیده به محل" }, { status: "in_progress", label: "در حال امدادرسانی" },
  { status: "completed", label: "پایان یافته" }
];
export interface MissionWorkspaceOptions {
  token: Ref<string | null>; owner: Ref<string | null>; visible: Ref<boolean>; map: Ref<MapLibreMap | null>;
  assignmentId: Ref<string | null>; verified: Ref<boolean>; acceptedId: Ref<string | null>;
  reducedMotion: Ref<boolean>; ensureSession: () => Promise<unknown>;
}
/** V2 coordination only. Server mutations, route requests and GPS safety stay in their domain controllers. */
export function useMissionWorkspace(options: MissionWorkspaceOptions) {
  let disposed = false;
  const session = computed(() => {
    const claims = decodeAccessTokenClaims(options.token.value);
    return claims?.sub === options.owner.value && typeof claims?.sessionId === "string"
      ? accountSessionKey(options.owner.value, options.token.value) : null;
  });
  const desk = useMissionDesk(options.token, options.owner, options.ensureSession);
  const authorizedId = computed(() => session.value && options.verified.value && !desk.terminalHold.value &&
    desk.activeMission.value?.id === options.assignmentId.value ? desk.activeMission.value?.id ?? null : null);
  const routing = useMissionRoutes(options.token, options.owner, authorizedId, options.ensureSession);
  const tool = ref<"route" | "status" | "team" | "legend" | null>(null);
  const section = ref<"plan" | "stops" | "transport" | "alternatives">("plan");
  const picking = ref(false), pickMode = ref<"direct" | "center">("direct"), following = ref(true);
  const deleteOpen = ref(false), saveWarning = ref<string | null>(null);
  const duration = () => options.reducedMotion.value ? 0 : 300;
  const navigation = useRouteNavigation(options.owner, authorizedId, routing.selectedRoute, routing.profile,
    camera => { if (options.visible.value && following.value) options.map.value?.easeTo({ ...camera, duration: duration() }); }, undefined,
    () => { if (options.visible.value) options.map.value?.easeTo({ bearing: 0, pitch: 0, duration: duration() }); });
  const alternatives = createMissionRouteWorkspace(routing.selectRoute);
  const canSearchWaypoint = computed(() => !!authorizedId.value && !desk.loading.value && !desk.error.value &&
    routing.target.value?.missionId === authorizedId.value);
  const canEdit = computed(() => canSearchWaypoint.value && !navigation.active.value);
  const activeStep = computed(() => missionSteps.findIndex(step => step.status === desk.activeMission.value?.status));
  const currentStatus = computed(() => missionSteps[activeStep.value]?.label ?? "در حال بررسی");
  const nextStatus = computed(() => ({ on_the_way: "شروع حرکت؛ در راه هستم", arrived: "به محل حادثه رسیده‌ام",
    in_progress: "امدادرسانی را آغاز کردم", completed: "امدادرسانی پایان یافت" })[desk.nextStatus.value as "on_the_way" | "arrived" | "in_progress" | "completed"] ?? "");
  const incidentDistance = computed(() => incidentDistanceMetres(navigation.fix.value, routing.target.value?.incident ?? null));
  function focus(id: string): void {
    void nextTick(() => { if (!disposed && options.visible.value && typeof document !== "undefined") document.getElementById(id)?.focus({ preventScroll: true }); });
  }
  function closeSection(restore = true): void {
    if (restore) alternatives.close(); else alternatives.reset();
    section.value = "plan"; picking.value = false; focus("mission-route-panel");
  }
  function closeTool(): void {
    const previous = tool.value; closeSection(); tool.value = null;
    if (previous) focus(`mission-tool-${previous}`);
  }
  function openTool(next: NonNullable<typeof tool.value>): void {
    if (!authorizedId.value || desk.terminalHold.value) return;
    if (tool.value === next) { closeTool(); return; }
    closeSection(); tool.value = next;
    focus(next === "route" ? "mission-route-panel" : next === "legend" ? "mission-map-legend" : `mission-${next}-panel`);
  }
  function openRoute(): void { if (tool.value !== "route") openTool("route"); }
  function openSection(next: typeof section.value): void {
    if (!canEdit.value) return;
    closeSection();
    if (next === "alternatives") alternatives.openAlternatives(routing.selectedIndex.value);
    if (next === "transport") alternatives.openTransport();
    section.value = next; focus(next === "transport" ? "map-point-transport-choices-sheet" : "mission-route-panel");
  }
  function preview(index: number): void { if (canEdit.value) alternatives.preview(index, routing.routes.value.length); }
  function acceptAlternative(): void { if (canEdit.value) { alternatives.accept(); closeSection(false); } }
  function confirmTransport(profile: TransportProfile): void {
    if (!canEdit.value || section.value !== "transport" || !["car", "bicycle", "foot"].includes(profile)) return;
    if (profile !== routing.profile.value) { routing.selectProfile(profile); if (routing.from.value) void routing.findRoutes(); }
    closeSection();
  }
  function stopGuidance(): void { navigation.stop(); navigation.dismissError(); following.value = true; }
  function addSearchWaypoint(lat: number, lon: number, expectedId?: string): boolean {
    if (!canSearchWaypoint.value || expectedId && expectedId !== authorizedId.value) return false;
    // Validate before stopping guidance; malformed/stale search consent must not disturb it.
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || routing.via.value.length >= 6) return false;
    stopGuidance(); const added = routing.addWaypoint({ lat, lon });
    if (added) { picking.value = false; openRoute(); }
    return added;
  }
  function addStop(lat: number, lon: number): boolean {
    if (!canEdit.value || !routing.addWaypoint({ lat, lon })) return false;
    picking.value = false; focus("mission-route-panel"); return true;
  }
  function togglePick(): void {
    // Cancellation is always available, even if verification or the six-stop
    // allowance changed while a picker was already open.
    if (picking.value) { picking.value = false; focus("mission-route-panel"); return; }
    if (!canEdit.value || routing.via.value.length >= 6) return;
    picking.value = true; focus("mission-cancel-waypoint");
  }
  function startGuidance(): boolean {
    if (!canEdit.value || !options.map.value || !routing.selectedRoute.value || !options.token.value || !authorizedId.value) return false;
    following.value = true;
    if (!navigation.start()) return false;
    const route = routing.selectedRoute.value, id = authorizedId.value, key = session.value;
    const profile = routing.profile.value;
    saveWarning.value = null;
    void saveSuggestedMissionRoute(options.token.value, id, { polyline: route.polyline, profile, distanceM: route.distance_m }).catch(() => {
      if (!disposed && session.value === key && authorizedId.value === id && routing.selectedRoute.value === route)
        saveWarning.value = "راهبری شروع شد، اما ذخیرهٔ مسیر مأموریت انجام نشد؛ اتصال را بررسی کنید.";
    });
    closeTool(); return true;
  }
  function resume(): void { following.value = true; navigation.recenter(); }
  function pause(): void { if (navigation.active.value) following.value = false; }
  function resetUi(): void {
    tool.value = null; section.value = "plan"; alternatives.reset(); picking.value = false;
    deleteOpen.value = false; saveWarning.value = null; following.value = true;
  }
  function ended(id: string): void {
    if (desk.activeMission.value?.id !== id) return;
    desk.markTerminalEvent(id); resetUi(); navigation.stop(); routing.reset(); void desk.load();
  }
  function clearPlan(): void {
    if (!canEdit.value) return;
    deleteOpen.value = false; routing.clearPlan(); closeTool();
  }
  function dismiss(): boolean {
    if (!options.visible.value) return false;
    if (desk.cancellationOpen.value) {
      if (!desk.cancelling.value) { desk.dismissCancellation(); focus("v2-mission-more"); }
      return true;
    }
    if (deleteOpen.value) { deleteOpen.value = false; focus("mission-route-panel"); return true; }
    if (picking.value) { picking.value = false; focus("mission-route-panel"); return true; }
    if (tool.value === "route" && section.value !== "plan") { closeSection(); return true; }
    if (tool.value) { closeTool(); return true; }
    return false;
  }
  watch(routing.routes, () => { alternatives.reset(); if (section.value === "alternatives") section.value = "plan"; }, { flush: "sync" });
  watch(authorizedId, id => { resetUi(); stopGuidance(); if (id) void routing.open(); }, { flush: "sync" });
  watch(options.visible, visible => { if (!visible) { picking.value = false; if (section.value !== "plan") closeSection(); } });
  watch(routing.error, error => { if (error && !tool.value) openRoute(); });
  watch(session, key => { resetUi(); navigation.stop(); routing.reset(); desk.reset(); if (key) void desk.load(); }, { immediate: true, flush: "sync" });
  watch([options.assignmentId, options.verified, options.acceptedId], () => { if (session.value) void desk.load(); });
  onScopeDispose(() => { disposed = true; navigation.stop(); routing.reset(); desk.reset(); });
  return { desk, routing, navigation, authorizedId, tool, section, picking, pickMode, following, deleteOpen, saveWarning,
    canSearchWaypoint, canEdit, activeStep, currentStatus, nextStatus, incidentDistance, focus, closeSection, closeTool, openTool,
    openRoute, openSection, preview, acceptAlternative, confirmTransport, stopGuidance, addSearchWaypoint, addStop, togglePick,
    startGuidance, resume, pause, ended, clearPlan, dismiss };
}
export type MissionWorkspaceController = ReturnType<typeof useMissionWorkspace>;
