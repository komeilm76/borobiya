<template>
  <div class="v2-companions" role="group" aria-label="موقعیت همراهان روی نقشه">
    <button v-for="control in controls" :key="control.key" type="button" class="v2-companions__control"
      :class="{ 'v2-companions__control--stale': control.peers.every(peer => peer.stale) }"
      :style="{ left: `${control.x}px`, top: `${control.y}px` }" :data-edge="control.edge ?? undefined"
      :data-peer-id="control.peers.length === 1 ? control.peers[0]!.userId : undefined"
      :aria-label="label(control)" :aria-pressed="control.peers.some(peer => peer.userId === selectedId)"
      :aria-haspopup="control.peers.length > 1 || !control.edge || outsideCoverage(control.peers[0]!) ? 'dialog' : undefined" @click.stop="activate(control)">
      <span class="v2-companions__face" aria-hidden="true">{{ control.edge ? companionEdgeArrows[control.edge] : control.peers.length > 1 ? control.peers.length.toLocaleString('fa-IR') : avatarInitial(control.peers[0]!.name) }}</span>
      <span class="v2-companions__copy" aria-hidden="true"><strong dir="auto">{{ control.peers.length > 1 ? `${control.peers.length.toLocaleString('fa-IR')} همراه نزدیک هم` : control.peers[0]!.name }}</strong>
        <small>{{ control.edge ? outsideCoverage(control.peers[0]!) ? 'جزئیات؛ بیرون از پوشش' : 'نمایش در قاب آزاد نقشه' : control.peers.length > 1 ? 'انتخاب همراه' : control.peers[0]!.stale ? 'قدیمی یا بدون زمان' : 'موقعیت تازه' }}</small></span>
    </button>
    <v-dialog :model-value="choices.length > 0" max-width="26rem" :close-on-back="false" data-v2-secondary aria-label="انتخاب همراهان نزدیک هم" @update:model-value="closeChoices">
      <v-card rounded="xl" dir="rtl"><v-card-title>کدام همراه؟</v-card-title><v-list>
        <v-list-item v-for="peer in choices" :key="peer.userId" :title="peer.name" :subtitle="peer.stale ? 'موقعیت قدیمی یا بدون زمان' : 'موقعیت تازه'"
          @click="choose(peer.userId)" />
      </v-list><v-card-actions><v-btn @click="closeChoices">بازگشت به نقشه</v-btn></v-card-actions></v-card>
    </v-dialog>
  </div>
</template>
<script setup lang="ts">
import { computed, nextTick, ref, toRef, watch } from "vue";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { CompanionMapPeer } from "@/live/companion-locations";
import { avatarInitial } from "@/live/avatar-initial";
import { useReducedMotion } from "@/composables/useMotion";
import { useCompanionMap } from "@/map-v2/use-companion-map";
import { companionEdgeArrows, companionEdgeNames, type CompanionControl } from "@/map-v2/companion-layout";
const props = defineProps<{ map: MapLibreMap | null; peers: readonly CompanionMapPeer[]; enabled: boolean; selectedId: string | null }>();
const emit = defineEmits<{ select: [id: string] }>();
const reduced = useReducedMotion();
const { controls } = useCompanionMap({ map: toRef(props, "map"), peers: toRef(props, "peers"), enabled: toRef(props, "enabled"),
  dockTop: () => {
    const dock = document.querySelector(".workspace-dock")?.getBoundingClientRect();
    const map = props.map?.getContainer().getBoundingClientRect();
    return dock && map && dock.top > map.top + map.height / 2 ? dock.top - map.top : undefined;
  } });
const choiceIds = ref<string[]>([]);
const choices = computed(() => props.enabled ? props.peers.filter(peer => choiceIds.value.includes(peer.userId)) : []);
function resetChoices(restore: boolean): void {
  const id = choiceIds.value[0]; choiceIds.value = [];
  if (restore) void nextTick(() => { if (!id || !focusPeer(id)) document.getElementById("v2-section-sharing")?.focus(); });
}
function closeChoices(): void { resetChoices(true); }
function choose(id: string): void { resetChoices(false); if (props.enabled && props.peers.some(peer => peer.userId === id)) emit("select", id); }
function label(control: CompanionControl): string {
  if (control.peers.length > 1) return `انتخاب از ${control.peers.length.toLocaleString("fa-IR")} همراه نزدیک هم`;
  const peer = control.peers[0]!;
  if (outsideCoverage(peer)) return `اطلاعات همراه ${peer.name}؛ بیرون از محدودهٔ نقشهٔ نصب‌شده؛ ${peer.stale ? "موقعیت قدیمی یا بدون زمان" : "موقعیت تازه"}`;
  return control.edge ? `${peer.name}؛ سمت ${companionEdgeNames[control.edge]}؛ نمایش در قاب آزاد نقشه؛ ${peer.stale ? "موقعیت قدیمی یا بدون زمان" : "موقعیت تازه"}`
    : `اطلاعات همراه ${peer.name}؛ ${peer.stale ? "موقعیت قدیمی یا بدون زمان" : "موقعیت تازه"}`;
}
function outsideCoverage(peer: CompanionMapPeer): boolean {
  const bounds = props.map?.getMaxBounds(); return !!bounds && !bounds.contains(peer.position);
}
function activate(control: CompanionControl): void {
  if (!props.enabled) return;
  if (control.peers.length > 1) { choiceIds.value = control.peers.map(peer => peer.userId); return; }
  const peer = props.peers.find(peer => peer.userId === control.peers[0]?.userId);
  if (!peer) return;
  if (control.edge && !outsideCoverage(peer)) props.map?.easeTo({ center: peer.position, zoom: Math.max(props.map.getZoom(), 14), duration: reduced.value ? 0 : 240 });
  else choose(peer.userId);
}
watch(() => props.enabled, enabled => { if (!enabled) resetChoices(false); }, { flush: "sync" });
watch(choices, peers => { if (!peers.length && choiceIds.value.length) closeChoices(); }, { flush: "sync" });
function focusPeer(id: string): boolean {
  const control = controls.value.find(control => control.peers.some(peer => peer.userId === id));
  const buttons = document.querySelectorAll<HTMLButtonElement>(".v2-companions__control");
  const index = controls.value.indexOf(control!);
  const button = buttons[index]; if (!button) return false;
  button.focus({ preventScroll: true }); return true;
}
defineExpose({ focusPeer, dismiss: () => { if (!choiceIds.value.length) return false; closeChoices(); return true; } });
</script>
<style scoped>
.v2-companions { position: absolute; inset: 0; z-index: 6; pointer-events: none; }
.v2-companions__control { position: absolute; transform: translate(-50%, -50%); width: 144px; height: 60px; display: flex; align-items: center;
  gap: 6px; padding: 5px; border: 1px solid var(--bb-color-outline); border-radius: var(--bb-radius-nested); pointer-events: auto;
  background: var(--bb-color-surface); color: var(--bb-color-text); box-shadow: var(--bb-shadow-item); direction: rtl; }
.v2-companions__face { display: grid; place-items: center; flex: 0 0 36px; height: 36px; border-radius: 50%; background: var(--bb-color-primary); color: var(--bb-color-onPrimary); font-weight: var(--bb-weight-bold); }
.v2-companions__copy { min-width: 0; text-align: start; display: grid; }
.v2-companions__copy strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--bb-font-caption); }
.v2-companions__copy small { font-size: var(--bb-font-caption); }
.v2-companions__control--stale { border-style: dashed; }
.v2-companions__control--stale .v2-companions__face { background: var(--bb-color-muted); color: var(--bb-color-surface); }
.v2-companions__control[aria-pressed="true"], .v2-companions__control:focus-visible { outline: 3px solid var(--bb-color-primary); outline-offset: 2px; }
.v2-companions__control[data-edge] { border-color: var(--bb-color-primary); }
@media (forced-colors: active) { .v2-companions__control { border-color: CanvasText; } .v2-companions__face { background: Highlight; color: HighlightText; } }
</style>
