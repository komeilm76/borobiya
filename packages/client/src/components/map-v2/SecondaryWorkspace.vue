<template>
  <div>
    <CompanionMapLayer ref="companionLayer" :map="map" :peers="live.mapPeers.value" :enabled="mode === 'sharing' && visible"
      :selected-id="selectedId" @select="selectPeer($event, false)" />
    <v-dialog :close-on-back="false" data-v2-secondary :model-value="open" :fullscreen="isPhone" :max-width="isPhone ? undefined : '30rem'" scrollable
      :aria-label="mode === 'sharing' ? 'همراهان' : 'تاریخچهٔ مسیر'" @update:model-value="$emit('close')">
      <v-card rounded="xl" dir="rtl"><v-card-title class="v2-secondary-heading"><h2>{{ mode === 'sharing' ? 'همراهان' : 'تاریخچهٔ مسیر' }}</h2>
        <v-btn icon="mdi-close" variant="text" aria-label="بازگشت به نقشه" @click="$emit('close')" /></v-card-title>
        <v-card-text>
          <template v-if="mode === 'sharing'">
            <LiveCompanionPanel :api="live" :visible="visible" :selected-user-id="selectedId" :broadcast-status="broadcast.view.tone === 'warn' || broadcast.view.tone === 'error' ? broadcast.view : null"
              @update:visible="visible = $event" @select="selectPeer" @create-share="shareOpen = true" />
            <p v-if="peerError" role="alert">{{ peerError }}</p>
          </template>
          <template v-else>
            <HistoryPlaybackPanel ref="historyPanel" :api="playback" expanded managed-back :active="open && mode === 'history'" :show-return-to-track="!!playback.boundsForMap.value" @return-to-track="fitHistory" />
            <v-btn to="/_user/mission-history" variant="text">سوابق مأموریت‌ها</v-btn>
            <v-btn to="/_user/sos-history" variant="text">درخواست‌های امداد</v-btn>
          </template>
        </v-card-text>
      </v-card>
    </v-dialog>
    <CompanionDetailSheet managed-focus data-v2-secondary :peer="detail.peer.value" :observed-at-ms="detail.observedAt.value" :profile="detail.profile.value"
      :profile-loading="detail.profileLoading.value" :profile-failed="detail.profileFailed.value" :place="detail.place.value"
      :place-loading="detail.placeLoading.value" :place-failed="detail.placeFailed.value" @close="closeDetail"
      @retry-profile="detail.loadProfile" @retry-place="detail.loadPlace" @after-leave="restoreClosedDetailFocus" />
    <ShareDialog ref="shareDialog" managed-back v-model="shareOpen" :fullscreen="isPhone" @shared="shared" />
    <v-snackbar v-model="shareSuccess" color="success" role="status">اشتراک موقعیت در سرور ثبت شد.</v-snackbar>
  </div>
</template>
<script setup lang="ts">
import CompanionMapLayer from "./CompanionMapLayer.vue";
import { accountSessionKey } from "@/composables/device-identity";
import { computed, defineAsyncComponent, nextTick, onScopeDispose, ref, watch } from "vue";
import type { Map as MapLibreMap } from "maplibre-gl";
import { useAuthStore } from "@/stores/auth";
import { useBroadcastStore } from "@/stores/broadcast";
import { useThemeStore } from "@/stores/theme";
import { useIsPhone } from "@/composables/useMediaQuery";
import { useReducedMotion } from "@/composables/useMotion";
import { useHistoryPlayback } from "@/composables/use-history-playback";
import { useLiveCompanions } from "@/composables/use-live-companions";
import { historyPlaybackStyle } from "@/history/playback";
import { planPlaybackSync } from "@/history/playback-map-sync";
import { liveCompanionsStyle } from "@/live/companion-locations";
import { planOverlaySync, planOverlayRemoval, pointsOverlay } from "@/map/overlay-sync";
import { useCompanionDetail } from "@/map-v2/use-companion-detail";
import { applyOverlayOperations, overlayState } from "@/map-v2/map-overlays";
const CompanionDetailSheet = defineAsyncComponent(() => import("@/components/map/CompanionDetailSheet.vue"));
const LiveCompanionPanel = defineAsyncComponent(() => import("@/components/map/LiveCompanionPanel.vue"));
const HistoryPlaybackPanel = defineAsyncComponent(() => import("@/components/map/HistoryPlaybackPanel.vue"));
const ShareDialog = defineAsyncComponent(() => import("@/components/sharing/ShareDialog.vue"));
const props = defineProps<{ map: MapLibreMap | null; mode: "sharing" | "history"; open: boolean }>();
const emit = defineEmits<{ close: [] }>();
const auth = useAuthStore(), broadcast = useBroadcastStore(), theme = useThemeStore();
const isPhone = useIsPhone(), reduced = useReducedMotion();
const playback = useHistoryPlayback({ accessToken: computed(() => auth.accessToken), ownerId: computed(() => auth.user?.id ?? null),
  ensureSession: () => auth.ensureSession(), refreshSession: () => auth.refreshSession() });
const live = useLiveCompanions({ accessToken: computed(() => auth.accessToken), ownUserId: computed(() => auth.user?.id ?? null), ensureSession: () => auth.ensureSession() });
const visible = ref(true), shareOpen = ref(false), shareSuccess = ref(false);
const companionLayer = ref<InstanceType<typeof CompanionMapLayer> | null>(null);
const shareDialog = ref<{ dismiss: () => boolean } | null>(null);
const historyPanel = ref<{ dismiss: () => boolean } | null>(null);
const detail = useCompanionDetail(live, computed(() => auth.accessToken), computed(() => props.mode === "sharing" && visible.value));
const selectedId = detail.id, peerError = ref<string | null>(null);
const historyStyle = computed(() => historyPlaybackStyle(theme.isDark));
const peerStyle = computed(() => liveCompanionsStyle(theme.isDark));
function paint(): void {
  const map = props.map;
  if (!map?.isStyleLoaded()) return;
  const state = overlayState(map);
  applyOverlayOperations(map, props.mode === "history" ? planPlaybackSync(state, historyStyle.value, playback.frame.value)
    : planOverlayRemoval(state, historyStyle.value));
  applyOverlayOperations(map, props.mode === "sharing" ? planOverlaySync(overlayState(map), peerStyle.value,
    () => visible.value ? live.overlay.value : pointsOverlay([])) : planOverlayRemoval(overlayState(map), peerStyle.value));
}
function fitHistory(): void {
  if (props.mode !== "history") return;
  const bounds = playback.boundsForMap.value;
  if (bounds) props.map?.fitBounds(bounds, { padding: { top: 100, bottom: 110, left: 48, right: 48 }, duration: reduced.value ? 0 : 240 });
}
function selectPeer(id: string, center = true): void {
  const peer = live.mapPeers.value.find(item => item.userId === id);
  if (!peer || !live.registry.value[id]) { peerError.value = "این همراه هنوز موقعیت قابل‌نمایش ندارد."; return; }
  peerError.value = null; visible.value = true; selectedId.value = id; emit("close");
  const bounds = props.map?.getMaxBounds();
  if (center && bounds && !bounds.contains(peer.position)) peerError.value = "موقعیت این همراه خارج از محدودهٔ نقشهٔ نصب‌شده است.";
  else if (center) props.map?.easeTo({ center: peer.position, zoom: 16, duration: reduced.value ? 0 : 240 });
}
function restoreFocus(id: string | null = null): void {
  void nextTick(() => {
    if (id && companionLayer.value?.focusPeer(id)) return;
    document.getElementById(`v2-section-${props.mode}`)?.focus({ preventScroll: true });
  });
}
let closedDetailId: string | null = null;
function restoreClosedDetailFocus(): void {
  if (!selectedId.value && !props.open && !shareOpen.value && props.mode === "sharing") restoreFocus(closedDetailId);
  closedDetailId = null;
}
function closeDetail(): void { const id = selectedId.value; closedDetailId = id; selectedId.value = null; restoreFocus(id); }
function dismiss(): boolean {
  // Do not dismiss a private sheet underneath a menu, SOS dialog or nested device chooser.
  const overlays = Array.from(document.querySelectorAll<HTMLElement>(".v-overlay--active"));
  const top = overlays.sort((a, b) => Number(getComputedStyle(b).zIndex) - Number(getComputedStyle(a).zIndex))[0];
  if (top && !top.hasAttribute("data-v2-secondary")) return false;
  if (historyPanel.value?.dismiss()) return true;
  if (shareOpen.value) { shareDialog.value?.dismiss(); return true; }
  if (companionLayer.value?.dismiss()) return true;
  if (selectedId.value) { closeDetail(); return true; }
  if (props.open) { emit("close"); return true; }
  return false;
}
defineExpose({ dismiss });
watch(shareOpen, (open, previous) => { if (!open && previous) void nextTick(() => document.getElementById("map-share-location-button")?.focus()); });
watch(() => detail.peer.value?.userId, (next, previous) => { if (!next && previous) restoreFocus(previous); });
function shared(): void { shareOpen.value = false; shareSuccess.value = true; void broadcast.refreshPriority(); }
watch([() => props.mode, visible, historyStyle, peerStyle, live.overlay, playback.frame], paint);
watch(() => props.mode, () => { playback.pause(); shareOpen.value = false; peerError.value = null; paint(); });
watch(playback.boundsForMap, fitHistory);
function removeOverlays(map: MapLibreMap | null): void {
  if (!map?.isStyleLoaded()) return;
  applyOverlayOperations(map, planOverlayRemoval(overlayState(map), historyStyle.value));
  applyOverlayOperations(map, planOverlayRemoval(overlayState(map), peerStyle.value));
}
watch(() => props.map, (map, previous) => {
  previous?.off("style.load", paint); if (previous) removeOverlays(previous); map?.on("style.load", paint); paint();
}, { immediate: true });
watch(() => accountSessionKey(auth.user?.id ?? null, auth.accessToken), () => {
  selectedId.value = null; shareOpen.value = false; shareSuccess.value = false; peerError.value = null;
}, { flush: "sync" });
onScopeDispose(() => {
  playback.pause(); const map = props.map; map?.off("style.load", paint);
  removeOverlays(map);
});
</script>
<style scoped>
.v2-secondary-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.v2-secondary-heading h2 { font-size: var(--bb-font-title); }
</style>
