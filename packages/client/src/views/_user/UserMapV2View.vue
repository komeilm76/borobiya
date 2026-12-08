<template>
  <section class="map-v2" aria-label="نقشهٔ سفر و مأموریت" dir="rtl">
    <MapCanvas class="map-v2__canvas" :style-url="mapStyle" :constrain-bounds="!workspace.missionActive.value && mode !== 'missions'"
      :show-navigation="false" @ready="ready" @coverage-changed="trip.paint()" />
    <MapCenterPin v-if="trip.picking.value && workspace.canPlan.value && !trip.direct.value && !trip.searchOpen.value"
      :marker-class="marker" :moving="trip.moving.value" :position="trip.pickAnchor.value" />

    <WorkspaceDock class="map-v2__dock" :active="mode" :state="workspace.state.value" @select="choose" @sos="sos.openSheet()" />

    <div class="map-v2__map-actions" role="group" aria-label="ابزارهای نقشه">
      <v-btn icon="mdi-crosshairs-gps" color="surface" variant="flat" aria-label="نمایش موقعیت من" :disabled="!map" @click="trip.locate" />
      <v-btn icon="mdi-compass-outline" color="surface" variant="flat" aria-label="جهت شمال و نمای تخت نقشه" :disabled="!map" @click="north" />
      <v-btn v-if="mode === 'sharing' || mode === 'history'" :icon="mode === 'sharing' ? 'mdi-account-group-outline' : 'mdi-map-clock-outline'"
        color="surface" variant="flat" :aria-label="mode === 'sharing' ? 'باز کردن همراهان' : 'باز کردن تاریخچه'" @click="secondaryOpen = true" />
      <v-btn v-if="mode === 'missions' && workspace.missionActive.value" icon="mdi-map-search-outline" class="v2-mission-search"
        color="surface" variant="flat" aria-label="جست‌وجوی ایستگاه مأموریت" :disabled="!missionPanel?.canSearchWaypoint || !workspace.assignment.verified"
        @click="trip.searchOpen.value = true" />
    </div>
    <Transition :name="surfaceTransition">
      <p v-if="trip.own.error.value && !trip.journey.navigating.value" class="map-v2__notice" role="status">{{ trip.own.error.value }}</p>
    </Transition>

    <TripWorkspace ref="tripPanel" v-if="mode === 'trips' && !workspace.missionActive.value" :trip="trip" :can-plan="workspace.canPlan.value"
      locked-reason="وضعیت مأموریت هنوز تأیید نشده؛ مشاهدهٔ نقشه آزاد است، اما ساخت مسیر نیاز به تأیید دارد."
      @verify="workspace.assignment.refresh()" />
    <MissionWorkspace ref="missionPanel" v-if="auth.user?.role === 'user' && (mode === 'missions' || workspace.missionActive.value)"
      v-show="mode === 'missions'" :visible="mode === 'missions'" :map="map" :marker="marker"
      :own-position="trip.own.position.value" @focus-own="trip.locate" />
    <OfferReviewDialog ref="offerPanel" v-if="auth.user?.role === 'user'" />
    <SecondaryWorkspace ref="secondaryPanel" v-if="mode === 'sharing' || mode === 'history'" :map="map" :mode="mode" :open="secondaryOpen" @close="closeSecondary" />

    <v-dialog :close-on-back="false" data-v2-back="nearby" :model-value="trip.nearby.value.length > 0" max-width="30rem" scrollable
      aria-labelledby="v2-nearby-title" @update:model-value="trip.nearby.value = []" @after-leave="restoreNearbyFocus">
      <v-card rounded="xl" dir="rtl"><v-card-title id="v2-nearby-title">مکان‌های نزدیک</v-card-title>
        <v-card-text><p>یک مکان را انتخاب کنید؛ نام و نشانی را بررسی کنید.</p>
          <ul class="map-v2__nearby" aria-label="مکان‌های نزدیک روی نقشه">
            <li v-for="place in trip.nearby.value" :key="place.placeId"><button type="button" @click="trip.chooseNearby(place)">
              <strong>{{ place.name }}</strong><span>{{ place.address }}</span>
            </button></li>
          </ul>
        </v-card-text><v-card-actions><v-btn @click="trip.nearby.value = []">بستن</v-btn></v-card-actions></v-card>
    </v-dialog>
    <v-dialog :close-on-back="false" data-v2-back="stop" :model-value="!!missionSearch.pending.value" max-width="30rem" aria-labelledby="v2-mission-stop-title"
      :persistent="missionSearch.busy.value" @update:model-value="open => { if (!open) missionSearch.cancel(); }" @after-leave="restoreSearchFocus">
      <v-card rounded="xl" dir="rtl"><v-card-title id="v2-mission-stop-title">افزودن ایستگاه به مأموریت؟</v-card-title>
        <v-card-text><p>{{ missionSearch.pending.value?.place.name }}</p>
          <p>این مکان فقط یک ایستگاه میانی خواهد بود؛ محل حادثه مقصد نهایی می‌ماند. راهبری جاری برای تغییر مسیر متوقف می‌شود.</p>
          <v-alert v-if="missionSearch.error.value" type="error" variant="tonal" role="alert">{{ missionSearch.error.value }}</v-alert>
        </v-card-text><v-card-actions><v-btn :disabled="missionSearch.busy.value" @click="missionSearch.cancel">انصراف</v-btn>
          <v-btn color="primary" :loading="missionSearch.busy.value" @click="missionSearch.confirm">افزودن ایستگاه میانی</v-btn>
        </v-card-actions></v-card>
    </v-dialog>
    <v-dialog :close-on-back="false" data-v2-back="search" v-model="trip.searchOpen.value" :fullscreen="isPhone" :max-width="isPhone ? undefined : '32rem'" scrollable aria-label="جست‌وجوی مکان"
      @after-leave="restoreSearchFocus">
      <v-card rounded="xl" dir="rtl"><v-card-title class="map-v2__search-heading"><h2>جست‌وجوی {{ mode === 'missions' ? 'ایستگاه مأموریت' : trip.pickingOrigin.value ? 'مبدأ' : 'مقصد' }}</h2>
        <v-btn icon="mdi-close" variant="text" aria-label="بستن جست‌وجو" @click="trip.searchOpen.value = false" /></v-card-title>
        <v-card-text>
          <div class="map-v2__search-scope" role="group" aria-label="محدودهٔ جست‌وجو">
            <v-btn variant="tonal" :aria-pressed="trip.search.scope.value === 'viewport'" @click="trip.search.setScope('viewport')">محدودهٔ دید</v-btn>
            <v-btn variant="tonal" :aria-pressed="trip.search.scope.value === 'library'" @click="trip.search.setScope('library')">تمام نقشه</v-btn>
          </div>
          <PlaceSearchPanel :api="trip.search" :ready="!!map" @select="selectPlace" @show-all="trip.showAllResults" />
          <v-btn v-if="trip.search.results.value.length" block color="primary" variant="tonal" prepend-icon="mdi-map-marker-multiple" @click="trip.showAllResults">نمایش نتایج روی نقشه</v-btn>
</v-card-text></v-card>
    </v-dialog>
  </section>
</template>
<script setup lang="ts">
import { computed, defineAsyncComponent, inject, nextTick, ref, shallowRef, watch } from "vue";
import { useRoute } from "vue-router";
import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import type { GeocodeResult } from "@shared/index";
import MapCanvas from "@/components/map/MapCanvas.vue";
import MapCenterPin from "@/components/map/MapCenterPin.vue";
import WorkspaceDock from "@/components/map-v2/WorkspaceDock.vue";
import TripWorkspace from "@/components/map-v2/TripWorkspace.vue";
import { useAuthStore } from "@/stores/auth";
import { useThemeStore } from "@/stores/theme";
import { useSosSheetStore } from "@/stores/sos-sheet";
import { useIsPhone } from "@/composables/useMediaQuery";
import { useMotion } from "@/composables/useMotion";
import { mapStyleForTheme } from "@/components/map/map-canvas-options";
import { appBackBridge } from "@/map-v2/app-back-bridge";
import { useModalIsolation } from "@/map-v2/use-modal-isolation";
import { useWorkspaceBack } from "@/map-v2/use-workspace-back";
import { workspaceBackTarget } from "@/map-v2/workspace-back";
import { useWorkspace } from "@/map-v2/use-workspace";
import { accountSessionKey } from "@/composables/device-identity";
import { useMissionSearch } from "@/map-v2/use-mission-search";
import { useTripWorkspace } from "@/map-v2/use-trip-workspace";
import type { MapMode } from "@/map/map-mode-policy";
const OfferReviewDialog = defineAsyncComponent(() => import("@/components/map-v2/OfferReviewDialog.vue"));
const MissionWorkspace = defineAsyncComponent(() => import("@/components/map-v2/MissionWorkspace.vue"));
const SecondaryWorkspace = defineAsyncComponent(() => import("@/components/map-v2/SecondaryWorkspace.vue"));
const PlaceSearchPanel = defineAsyncComponent(() => import("@/components/map/PlaceSearchPanel.vue"));
useModalIsolation();
const auth = useAuthStore(), theme = useThemeStore(), sos = useSosSheetStore();
const route = useRoute();
const appBack = inject(appBackBridge, null);
const offerPanel = ref<{ dismiss: () => boolean | (() => void) } | null>(null);
const workspace = useWorkspace(); const mode = workspace.mode;
const map = shallowRef<MapLibreMap | null>(null), marker = shallowRef<typeof Marker | null>(null);
const isPhone = useIsPhone(); const motion = useMotion(); const surfaceTransition = motion.transitionName("v2-surface");
const trip = useTripWorkspace({ owner: computed(() => auth.user?.id ?? null), token: computed(() => auth.accessToken),
  map, workspace, dark: computed(() => theme.isDark), onSearchSelect: selectPlace });
const missionPanel = ref<{ dismiss: () => boolean; canSearchWaypoint: boolean; addSearchWaypoint: (lat: number, lon: number, missionId?: string) => boolean } | null>(null);
const missionSearch = useMissionSearch({
  session: computed(() => accountSessionKey(auth.user?.id ?? null, auth.accessToken)),
  missionId: computed(() => workspace.assignment.mission?.id ?? null),
  verified: computed(() => auth.user?.role === "user" && workspace.assignment.verified),
  activate: async () => { workspace.choose("missions"); await nextTick(); return mode.value === "missions" && !!missionPanel.value?.canSearchWaypoint; },
  addWaypoint: (lat, lon) => missionPanel.value?.addSearchWaypoint(lat, lon, workspace.assignment.mission?.id) ?? false
});
const mapStyle = computed(() => mapStyleForTheme(theme.isDark));
const tripPanel = ref<InstanceType<typeof TripWorkspace> | null>(null);
const secondaryPanel = ref<{ dismiss: () => boolean } | null>(null);
const secondaryOpen = ref(mode.value === "sharing" || mode.value === "history");
function ready(instance: MapLibreMap, MarkerClass: typeof Marker): void { map.value = instance; marker.value = MarkerClass; trip.attach(instance, MarkerClass); }
function choose(section: MapMode): void { workspace.choose(section); secondaryOpen.value = section === "sharing" || section === "history"; }
function closeSecondary(): void { secondaryOpen.value = false; void nextTick(() => document.getElementById(`v2-section-${mode.value}`)?.focus()); }
function north(): void { map.value?.easeTo({ bearing: 0, pitch: 0, duration: motion.reducedMotion.value ? 0 : 240 }); }
function selectPlace(place: GeocodeResult): void {
  if (mode.value === "missions") {
    if (!missionPanel.value?.canSearchWaypoint || !trip.search.select(place) || !missionSearch.propose(place)) return;
    trip.searchOpen.value = false; trip.showResults.value = false; trip.nearby.value = [];
    trip.search.deselect(); trip.paint(); return;
  }
  if (mode.value !== "trips" || !trip.search.select(place)) return;
  if (trip.select(place, place)) map.value?.easeTo({ center: [place.lon, place.lat], zoom: 16, duration: motion.reducedMotion.value ? 0 : 240 });
}
function restoreNearbyFocus(): void {
  // A result may open mission consent immediately; never steal its focus after the chooser leaves.
  if (workspaceBackTarget().owner !== "none") { trip.discardNearbyFocus(); return; }
  trip.restoreNearbyFocus(() => {
    const target = document.querySelector<HTMLElement>(mode.value === "missions" ? ".v2-mission-search" : trip.picking.value ? ".v2-trip-search" : "#map-point-route-sheet");
    target?.focus({ preventScroll: true }); return !!target && document.activeElement === target;
  });
}
function restoreSearchFocus(): void { if (!missionSearch.pending.value) document.querySelector<HTMLButtonElement>(mode.value === "missions" ? ".v2-mission-search" : ".v2-trip-search")?.focus(); }
watch([() => workspace.assignment.mission?.id, () => workspace.assignment.verified], () => {
  if (mode.value !== "missions") return;
  trip.searchOpen.value = false; trip.showResults.value = false; trip.nearby.value = []; trip.search.clear();
}, { flush: "sync" });
watch(mode, () => { missionSearch.cancel(); secondaryOpen.value = mode.value === "sharing" || mode.value === "history"; trip.searchOpen.value = false; });
useWorkspaceBack({ routeKey: computed(() => route.fullPath), enabled: computed(() => auth.isAuthenticated), dismiss: () => {
  const { owner, surface } = workspaceBackTarget();
  // Unknown overlays keep native ownership; never dismiss a hidden V2 surface.
  if (owner === "native") return false;
  if (owner === "sos" || owner === "menu") return appBack?.dismiss(owner) ?? false;
  if (owner === "offer") return offerPanel.value?.dismiss() ?? false;
  if (owner === "stop") { if (!missionSearch.busy.value) missionSearch.cancel(); return true; }
  if (owner === "search") { trip.searchOpen.value = false; return true; }
  if (owner === "nearby") { trip.nearby.value = []; return true; }
  if (owner === "secondary") return secondaryPanel.value?.dismiss() ?? false;
  if (owner === "mission") return missionPanel.value?.dismiss() ?? false;
  if (owner === "trip") return tripPanel.value?.dismiss(surface ?? undefined) ?? false;
  if (missionSearch.pending.value) { if (!missionSearch.busy.value) missionSearch.cancel(); return true; }
  if (trip.searchOpen.value) { trip.searchOpen.value = false; return true; }
  if (trip.nearby.value.length) { trip.nearby.value = []; return true; }
  if (tripPanel.value?.dismiss()) return true;
  if (mode.value === "missions" && missionPanel.value?.dismiss()) return true;
  if (secondaryPanel.value?.dismiss()) return true;
  if (trip.editingOrigin.value) { trip.editingOrigin.value = false; return true; }
  return false;
} });
</script>
<style>
/* DOM-backed markers are outside the SFC tree, but exclusively V2-owned. */
.v2-map-marker { width: 32px; height: 32px; border: 3px solid var(--bb-color-surface); border-radius: 50%; background: var(--bb-color-primary);
  color: var(--bb-color-onPrimary); box-shadow: var(--bb-shadow-item); }
.v2-map-marker[data-kind="search"] { width: 44px; height: 44px; }
.v2-map-marker[data-kind="origin"] { background: var(--bb-color-success); }
.v2-map-marker[data-kind="destination"] { background: var(--bb-color-error); }
.v2-map-marker[data-kind="own"] { width: 22px; height: 22px; }
.v2-map-marker__symbol { display: block; width: 8px; height: 8px; background: currentColor; border-radius: 50%; margin: auto; }
.v2-map-marker__caption { position: absolute; top: calc(100% + 8px); left: 50%; transform: translateX(-50%); white-space: nowrap;
  max-width: 180px; overflow: hidden; text-overflow: ellipsis; padding: 3px 8px; border: 1px solid var(--bb-color-outline);
  border-radius: var(--bb-radius-button-compact); font-family: var(--bb-font-family); font-size: var(--bb-font-caption);
  background: var(--bb-color-surface); color: var(--bb-color-text); }
.v2-map-marker:focus-visible { outline: 3px solid var(--bb-color-primary); outline-offset: 3px; }
.v2-surface-enter-active { transition: opacity var(--bb-motion-duration-standard), transform var(--bb-motion-duration-slow) var(--bb-motion-easing-spring); }
.v2-surface-leave-active { transition: opacity var(--bb-motion-duration-fast), transform var(--bb-motion-duration-standard) var(--bb-motion-easing-emphasized); }
.v2-surface-enter-from, .v2-surface-leave-to { opacity: 0; transform: translateY(var(--bb-motion-distance-medium)) scale(.985); }
@media (prefers-reduced-motion: reduce) { .v2-surface-enter-active, .v2-surface-leave-active { transition: none; } .v2-surface-enter-from, .v2-surface-leave-to { transform: none; } }
</style>
<style scoped>
.map-v2 { position: relative; height: 100dvh; width: 100%; overflow: hidden; isolation: isolate; color: var(--bb-color-text); background: var(--bb-color-background); }
.map-v2__canvas { position: absolute; inset: 0; height: 100%; }
.map-v2__dock { position: absolute; z-index: 15; top: calc(16px + env(safe-area-inset-top, 0px)); left: 50%; transform: translateX(-50%); }
.map-v2__map-actions { display: grid; gap: 8px; position: absolute; z-index: 10; right: calc(16px + env(safe-area-inset-right, 0px)); top: calc(100px + env(safe-area-inset-top, 0px)); }
.map-v2__map-actions :deep(.v-btn) { width: 48px; height: 48px; border: 1px solid var(--bb-color-outline); border-radius: var(--bb-radius-nested); box-shadow: var(--bb-shadow-item); }
.map-v2 :deep(.v2-trip-surface), .map-v2 :deep(.v2-route-host) { position: absolute; z-index: 7; right: 80px; bottom: 36px;
  width: min(380px, calc(100% - 100px)); max-height: calc(100dvh - 140px); overflow-y: auto; overscroll-behavior: contain;
  border-radius: var(--bb-radius-card); background: var(--bb-color-surface); box-shadow: var(--bb-shadow-sheet); }
.map-v2 :deep(.v2-trip-surface) { border: 1px solid var(--bb-color-outline); }
.map-v2 :deep(.v2-route-host:empty) { display: none; }
.map-v2 :deep(.v2-route-host section.point-route-shell), .map-v2 :deep(.v2-route-host section.point-route-choices-shell),
.map-v2 :deep(.v2-route-host section.point-transport-choices-shell) { position: static; width: 100%; max-width: none; pointer-events: auto; }
.map-v2 :deep(.v2-route-host .point-route), .map-v2 :deep(.v2-route-host .point-route-choices), .map-v2 :deep(.v2-route-host .point-transport-choices) { max-height: none; }
.map-v2__notice { position: absolute; z-index: 12; top: 90px; left: 16px; max-width: min(24rem, calc(100% - 100px)); background: var(--bb-color-surface); border: 1px solid var(--bb-color-warning); border-radius: var(--bb-radius-nested); padding: 12px; font-size: var(--bb-rescue-font-body); }
.map-v2__search-heading { display: flex; align-items: center; justify-content: space-between; }
.map-v2__search-scope { display: flex; gap: 8px; margin-bottom: 12px; }
.map-v2__search-scope [aria-pressed="true"] { outline: 2px solid var(--bb-color-primary); outline-offset: 1px; }
.map-v2__nearby { list-style: none; padding: 0; margin-block-start: 12px; display: grid; gap: 8px; }
.map-v2__nearby button { width: 100%; min-height: 48px; display: grid; gap: 6px; padding: 12px; text-align: start;
  overflow-wrap: anywhere; border: 1px solid var(--bb-color-outline); border-radius: var(--bb-radius-nested); background: var(--bb-color-surface); }
.map-v2__nearby span { font-size: var(--bb-font-caption); color: var(--bb-color-muted); }
.map-v2__nearby button:focus-visible { outline: 3px solid var(--bb-color-primary); outline-offset: 2px; }
.map-v2__search-heading h2 { font-size: var(--bb-font-title); }
@media (max-width: 799px) {
  .map-v2__dock { top: auto; bottom: calc(24px + env(safe-area-inset-bottom, 0px)); width: calc(100% - 24px); max-width: 420px; }
  .map-v2 :deep(.v2-trip-surface), .map-v2 :deep(.v2-route-host) { bottom: calc(100px + env(safe-area-inset-bottom, 0px)); right: 12px; width: calc(100% - 24px); max-width: 420px; max-height: calc(100dvh - 188px - env(safe-area-inset-bottom, 0px)); }
  .map-v2__map-actions { top: calc(16px + env(safe-area-inset-top, 0px)); right: 12px; display: flex; }
  .map-v2__notice { top: 80px; }
}
@media (max-height: 540px) { .map-v2 :deep(.v2-trip-surface) { max-height: calc(100dvh - 180px); } }
</style>
