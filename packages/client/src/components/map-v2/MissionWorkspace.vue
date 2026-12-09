<template>
  <section class="v2-mission-workspace" data-v2-mission aria-label="فضای مأموریت" dir="rtl" @keydown.esc.stop="dismiss">
    <MissionLivePanel v-if="mission.authorizedId.value && desk.activeMission.value" :key="mission.authorizedId.value" :mission="desk.activeMission.value"
      fullscreen external-canvas :visible="visible" :external-map="map" :external-marker="marker" :room-open="mission.tool.value === 'team'"
      :route-active="!!routing.target.value" @close-room="mission.closeTool" @sharing-change="teamSharing = $event" @mission-ended="mission.ended" @camera-selected="mission.pause" />
    <MapCenterPin v-if="visible && mission.picking.value && mission.pickMode.value === 'center'" :marker-class="marker" :moving="renderer.moving.value" />
    <div v-if="visible && mission.picking.value" class="v2-mission-picker">
      <div class="v2-mission-pick-modes" role="group" aria-label="روش انتخاب ایستگاه">
        <v-btn variant="tonal" :aria-pressed="mission.pickMode.value === 'center'" @click="mission.pickMode.value = 'center'">پین وسط</v-btn>
        <v-btn variant="tonal" :aria-pressed="mission.pickMode.value === 'direct'" @click="mission.pickMode.value = 'direct'">لمس نقشه</v-btn>
      </div>
      <MapPointPickerControls place="ایستگاه میانی" direct-label="لمس نقشه" direct-hint="برای افزودن ایستگاه روی نقشه لمس کنید."
        :mode="mission.pickMode.value" :preview="renderer.preview.value" confirm-id="mission-confirm-waypoint" cancel-id="mission-cancel-waypoint"
        @confirm="renderer.confirmCenter" @cancel="mission.togglePick" />
    </div>

    <nav v-if="mission.authorizedId.value" class="v2-mission-tools" aria-label="ابزارهای مأموریت">
      <v-btn v-for="item in tools" :key="item.id" :id="`mission-tool-${item.id}`" :icon="item.icon" :aria-label="item.label"
        :title="item.label" :aria-pressed="mission.tool.value === item.id" :color="mission.tool.value === item.id ? 'primary' : 'surface'"
        variant="flat" @click="mission.openTool(item.id)" />
      <v-btn v-if="navigation.active.value" icon="mdi-crosshairs-gps" color="surface" aria-label="بازگشت به دنبال‌کردن GPS" @click="mission.resume" />
      <v-btn ref="refreshButton" icon="mdi-refresh" color="surface" aria-label="تازه‌سازی وضعیت مأموریت" :loading="desk.loading.value" @click="desk.load()" />
      <v-btn icon="mdi-fit-to-screen" color="surface" aria-label="نمایش محل حادثه و مسیر مأموریت" @click="renderer.frame" />
    </nav>

    <Transition :name="transition" mode="out-in" @after-enter="focusActiveTool">
      <div v-if="desk.terminalHold.value || desk.error.value || !mission.authorizedId.value && desk.activeMission.value" key="verification" class="v2-mission-card v2-mission-notice" role="alert">
        <strong>{{ desk.terminalHold.value ? 'پایان مأموریت گزارش شد · در انتظار تأیید سرور' : 'وضعیت تازهٔ مأموریت تأیید نشد.' }}</strong>
        <p>{{ desk.error.value || 'تا تأیید وضعیت، تغییر مرحله، مسیر و لغو متوقف است.' }}</p>
        <v-btn color="primary" variant="tonal" :loading="desk.loading.value" @click="retryList">بررسی دوبارهٔ وضعیت</v-btn>
      </div>
      <section v-else-if="!desk.activeMission.value" key="idle" class="v2-mission-card v2-mission-idle mission-desk__empty" aria-label="پیشنهادهای مأموریت">
        <p v-if="desk.loading.value" role="status">در حال بررسی مأموریت…</p>
        <v-alert v-if="desk.cancelledMissionId.value || desk.completedMissionId.value" type="success" variant="tonal" role="status">{{ desk.cancelledMissionId.value ? 'لغو مأموریت در سرور ثبت شد؛ مرکز امداد برای جایگزینی امدادگر مطلع شد.' : 'پایان امدادرسانی در سرور ثبت شد.' }}</v-alert>
        <ProposalInboxContent ref="missionInbox" back-owner="mission" :selected-offer-id="null" compact-map :visible="visible"
          :map="map" :marker-class="marker" :own-position="ownPosition" mission-map-path="/_user/map_v2" @request-location="emit('focus-own')" />
      </section>
      <div v-else-if="mission.tool.value === 'route' && mission.section.value !== 'transport' && !mission.picking.value" key="route" id="mission-workspace" class="v2-mission-card v2-mission-route-card">
        <MissionRoutePanel :key="mission.authorizedId.value ?? ''" :mission="mission" @step="renderer.focusStep" />
      </div>
      <div v-else-if="mission.tool.value === 'status'" key="status" class="v2-mission-card">
        <MissionStatusPanel ref="missionStatus" managed-back :desk="desk" :visible="visible && !!mission.authorizedId.value" @close="mission.closeTool" />
      </div>
      <section v-else-if="mission.tool.value === 'legend'" key="legend" id="mission-map-legend" tabindex="-1" class="v2-mission-card v2-mission-notice" aria-label="راهنمای نقشه">
        <h2>راهنمای نقشه</h2><MapPointKey :kinds="['sos', 'start', 'stop', 'helper', 'requester', 'director']" show-gps />
        <p>مبدأ مسیر زنده نیست؛ تازگی موقعیت‌های اشتراکی را بررسی کنید.</p>
        <v-btn variant="text" @click="mission.closeTool">بازگشت به نقشه</v-btn>
      </section>
      <div v-else-if="!mission.tool.value && !mission.picking.value" key="progress" id="mission-workspace" class="v2-mission-card v2-mission-progress">
        <p v-if="navigation.active.value" class="v2-mission-guidance" role="status">{{ !navigation.fix.value ? 'راهبری فعال · در انتظار GPS' : mission.following.value ? 'راهبری GPS فعال است' : 'دنبال‌کردن نقشه متوقف است' }}
          <span v-if="mission.incidentDistance.value !== null"> · {{ formatRouteDistance(mission.incidentDistance.value) }} مستقیم تا حادثه (تقریبی)</span>
          <v-btn variant="text" color="error" @click="mission.stopGuidance">توقف راهبری</v-btn>
        </p>
        <p v-if="routing.error.value || navigation.error.value || mission.saveWarning.value" role="alert">{{ routing.error.value || navigation.error.value || mission.saveWarning.value }}</p>
        <MissionMapCards ref="missionCards" managed-back :active="visible && !!mission.authorizedId.value && !mission.tool.value && !mission.picking.value" :desk="desk" :steps="missionSteps" :active-step="mission.activeStep.value"
          :team-sharing="teamSharing" :current-status-label="mission.currentStatus.value" :next-status-label="mission.nextStatus.value" />
      </div>
    </Transition>
    <div class="v2-mission-transport">
      <PointTransportChoicesSheet :mission-id="mission.authorizedId.value ?? undefined" :mission-profile="routing.profile.value" :open="visible && mission.tool.value === 'route' && mission.section.value === 'transport'" :show-search="false" @confirm="mission.confirmTransport" @close="mission.closeSection()" />
    </div>
    <MissionCancellationDialog :desk="desk" @after-leave="restoreCancellationFocus" />
    <v-dialog v-model="mission.deleteOpen.value" :close-on-back="false" data-v2-back="mission" max-width="24rem" aria-labelledby="v2-mission-delete-title">
      <v-card rounded="xl" dir="rtl"><v-card-title id="v2-mission-delete-title">برنامهٔ مسیر پاک شود؟</v-card-title><v-card-text>فقط مسیر، مبدأ و ایستگاه‌های میانی پاک می‌شوند؛ محل حادثه و مأموریت حذف نمی‌شوند.</v-card-text>
        <v-card-actions><v-btn @click="mission.deleteOpen.value = false">انصراف</v-btn><v-btn color="error" :disabled="!mission.canEdit.value" @click="mission.clearPlan">پاک کردن مسیر</v-btn></v-card-actions></v-card>
    </v-dialog>
  </section>
</template>
<script setup lang="ts">
import { computed, nextTick, onScopeDispose, ref, toRef, watch } from "vue";
import { accountSessionKey } from "@/composables/device-identity";
import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import { useAuthStore } from "@/stores/auth";
import { useProposalInboxStore } from "@/stores/proposal-inbox";
import { useRescuerMissionShareStore } from "@/stores/rescuer-mission-share";
import { useThemeStore } from "@/stores/theme";
import { palettes } from "@/styles/tokens";
import { useMotion } from "@/composables/useMotion";
import { missionSteps, useMissionWorkspace } from "@/map-v2/use-mission-workspace";
import { useMissionMap } from "@/map-v2/use-mission-map";
import { formatRouteDistance } from "@/sos/route-preview";
import MissionLivePanel from "@/components/mission/MissionLivePanel.vue";
import MissionStatusPanel from "@/components/mission/MissionStatusPanel.vue";
import MissionMapCards from "@/components/mission/MissionMapCards.vue";
import ProposalInboxContent from "@/components/shell/ProposalInboxContent.vue";
import PointTransportChoicesSheet from "@/components/map/PointTransportChoicesSheet.vue";
import MapPointKey from "@/components/map/MapPointKey.vue";
import MapCenterPin from "@/components/map/MapCenterPin.vue";
import MapPointPickerControls from "@/components/map/MapPointPickerControls.vue";
import MissionRoutePanel from "./MissionRoutePanel.vue";
import MissionCancellationDialog from "./MissionCancellationDialog.vue";
const props = defineProps<{ visible: boolean; map: MapLibreMap | null; marker: typeof Marker | null; ownPosition: { lat: number; lon: number } | null }>();
const emit = defineEmits<{ 'focus-own': [] }>();
const auth = useAuthStore(), inbox = useProposalInboxStore(), assignment = useRescuerMissionShareStore(), theme = useThemeStore();
const motion = useMotion(), transition = motion.transitionName("v2-surface");
const mission = useMissionWorkspace({ token: computed(() => auth.accessToken), owner: computed(() => auth.user?.id ?? null),
  visible: toRef(props, "visible"), map: toRef(props, "map"), assignmentId: computed(() => assignment.mission?.id ?? null),
  verified: computed(() => assignment.verified), acceptedId: computed(() => inbox.acceptedMissionId), reducedMotion: motion.reducedMotion, ensureSession: () => auth.ensureSession() });
const { desk, routing, navigation } = mission;
const renderer = useMissionMap({ map: toRef(props, "map"), marker: toRef(props, "marker"), visible: toRef(props, "visible"),
  color: computed(() => palettes[theme.isDark ? "dark" : "light"].primary), reducedMotion: motion.reducedMotion, mission });
const tools = [{ id: "route", icon: "mdi-routes", label: "برنامهٔ مسیر مأموریت" }, { id: "team", icon: "mdi-account-group-outline", label: "اعضای مأموریت" },
  { id: "status", icon: "mdi-information-outline", label: "نمایش اطلاعات مأموریت" }, { id: "legend", icon: "mdi-map-legend", label: "راهنمای نقشه" }] as const;
const missionStatus = ref<InstanceType<typeof MissionStatusPanel> | null>(null);
const teamSharing = ref(false), missionCards = ref<{ dismiss: () => boolean } | null>(null), missionInbox = ref<{ dismiss: () => boolean } | null>(null);
const refreshButton = ref<{ $el: HTMLButtonElement } | null>(null);
let disposed = false, listFocusEpoch = 0;
watch([() => props.visible, mission.authorizedId,
  () => accountSessionKey(auth.user?.id ?? null, auth.accessToken)], () => { listFocusEpoch++; }, { flush: "sync" });
onScopeDispose(() => { disposed = true; listFocusEpoch++; });
async function retryList(event: MouseEvent): Promise<void> {
  const origin = event.currentTarget as HTMLElement | null, epoch = listFocusEpoch;
  const ownedFocus = !!origin && document.activeElement === origin;
  await desk.load(); await nextTick();
  // Successful verification replaces the error card (and its focused Retry).
  // Do not steal focus from deliberate navigation, a newer context or another overlay.
  if (!ownedFocus || disposed || epoch !== listFocusEpoch || !props.visible || !mission.authorizedId.value ||
    desk.error.value || desk.loading.value || document.activeElement !== origin && document.activeElement !== document.body ||
    document.querySelector(".v-overlay--active:not(.v-tooltip):not(.v-snackbar)")) return;
  const target = refreshButton.value?.$el;
  if (target?.isConnected && !target.disabled) target.focus({ preventScroll: true });
}
function focusActiveTool(): void {
  const tool = mission.tool.value;
  if (tool) mission.focus(tool === "route" ? "mission-route-panel" : tool === "legend" ? "mission-map-legend" : `mission-${tool}-panel`);
}
function restoreCancellationFocus(): void { if (props.visible) document.querySelector<HTMLButtonElement>(".mission-map-cards__more")?.focus({ preventScroll: true }); }
function dismiss(): boolean {
  if (!props.visible) return false;
  if (desk.cancellationOpen.value || mission.deleteOpen.value) return mission.dismiss();
  if (missionStatus.value?.dismiss() || missionInbox.value?.dismiss() || missionCards.value?.dismiss()) return true;
  return mission.dismiss();
}
defineExpose({ dismiss, addSearchWaypoint: mission.addSearchWaypoint, canSearchWaypoint: mission.canSearchWaypoint });
</script>
<style scoped>
:global(.v2-mission-selected-stop .bb-map-point__sign) { outline: 3px solid var(--bb-color-primary); outline-offset: 3px; }
.v2-mission-workspace { position: absolute; inset: 0; z-index: 6; pointer-events: none; color: var(--bb-color-text); }
.v2-mission-tools { position: absolute; top: calc(88px + env(safe-area-inset-top, 0px)); left: 16px; display: flex; flex-wrap: nowrap; overflow-x: auto; gap: 8px; max-width: calc(100% - 108px); pointer-events: auto; }
.v2-mission-tools :deep(.v-btn) { flex-shrink: 0; width: 44px; height: 44px; border: 1px solid var(--bb-color-outline); border-radius: var(--bb-radius-nested); box-shadow: var(--bb-shadow-item); }
.v2-mission-card, .v2-mission-transport :deep(.point-transport-choices-shell) { position: absolute; pointer-events: auto; right: 80px; bottom: 36px; width: min(400px, calc(100% - 108px)); max-height: min(65dvh, calc(100dvh - 180px - env(safe-area-inset-top, 0px))); background: var(--bb-color-surface); border: 1px solid var(--bb-color-outline); border-radius: var(--bb-radius-card); box-shadow: var(--bb-shadow-sheet); overflow-y: auto; overscroll-behavior: contain; }
.v2-mission-route-card { display: flex; flex-direction: column; overflow: hidden; }
.v2-mission-route-card > * { max-height: inherit; }
.v2-mission-idle { padding: 12px; }
.v2-mission-notice { padding: 16px; display: grid; gap: 12px; }
.v2-mission-notice h2 { margin: 0; font-size: var(--bb-font-title); }
.v2-mission-progress { padding: 8px; }
.v2-mission-guidance { margin: 0; padding: 8px; font-size: var(--bb-font-caption); }
.v2-mission-pick-modes { display: flex; gap: 8px; padding: 8px; background: var(--bb-color-surface); }
.v2-mission-picker { position: absolute; pointer-events: auto; top: 148px; max-height: calc(100dvh - 184px); overflow-y: auto; overscroll-behavior: contain; left: 16px; width: min(290px, calc(100% - 32px)); z-index: 8; }
.v2-mission-workspace :deep(.live-panel--fullscreen) { pointer-events: none; }
.v2-mission-workspace :deep(.live-panel__members) { pointer-events: auto; bottom: 36px; right: 80px; left: auto; width: min(400px, calc(100% - 108px)); }
.v2-mission-workspace :deep(.live-panel__room-alert) { max-width: min(28rem, calc(100% - 32px)); }
.v2-mission-transport :deep(.point-transport-choices) { width: 100%; max-height: none; position: static; }
@media (max-width: 799px) {
  .v2-mission-card, .v2-mission-transport :deep(.point-transport-choices-shell), .v2-mission-workspace :deep(.live-panel__members) { right: 12px; left: auto; bottom: calc(100px + env(safe-area-inset-bottom, 0px)); width: calc(100% - 24px); max-width: 420px; max-height: min(50dvh, calc(100dvh - 244px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))); }
  .v2-mission-tools { top: calc(80px + env(safe-area-inset-top, 0px)); left: 12px; max-width: calc(100% - 24px); gap: 6px; }
  .v2-mission-picker { top: auto; bottom: calc(100px + env(safe-area-inset-bottom, 0px)); left: auto; right: 12px; width: calc(100% - 24px); max-height: 150px; overflow-y: auto; }
}
</style>
