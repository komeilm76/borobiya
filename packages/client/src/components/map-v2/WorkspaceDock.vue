<template>
  <nav class="workspace-dock" aria-label="بخش‌های نقشه" dir="rtl">
    <button v-for="section in workspaceSections" :id="`v2-section-${section.id}`" :key="section.id" type="button"
      :aria-current="active === section.id ? 'page' : undefined" :aria-label="sectionReason(section.id, state)"
      :title="sectionReason(section.id, state)" :disabled="!available[section.id]"
      @click="$emit('select', section.id)">
      <v-icon :icon="section.icon" size="21" aria-hidden="true" /><span>{{ section.label }}</span>
    </button>
    <span class="workspace-dock__divider" aria-hidden="true" />
    <button id="v2-sos" type="button" class="workspace-dock__sos" aria-label="امداد؛ درخواست کمک اضطراری SOS" @click="$emit('sos')">
      <v-icon icon="mdi-alert-circle-outline" size="21" aria-hidden="true" /><span>امداد</span>
    </button>
  </nav>
</template>
<script setup lang="ts">
import { computed } from "vue";
import type { MapMode } from "@/map/map-mode-policy";
import { sectionAvailability, sectionReason, workspaceSections, type WorkspaceState } from "@/map-v2/workspace-policy";
const props = defineProps<{ active: MapMode; state: WorkspaceState }>();
defineEmits<{ select: [section: MapMode]; sos: [] }>();
const available = computed(() => sectionAvailability(props.state));
</script>
<style scoped>
.workspace-dock { display: flex; align-items: stretch; gap: 4px; padding: 5px; width: max-content; max-width: 100%;
  border: 1px solid var(--bb-color-outline); border-radius: var(--bb-radius-card); background: var(--bb-color-surface);
  box-shadow: var(--bb-shadow-rail); }
.workspace-dock button { display: flex; position: relative; flex-direction: column; align-items: center; justify-content: center;
  gap: 3px; min-width: 66px; min-height: 52px; padding: 6px 12px; border-radius: var(--bb-radius-nested);
  color: var(--bb-color-muted); font-size: var(--bb-font-caption); font-weight: var(--bb-weight-bold);
  transition: background-color var(--bb-motion-duration-standard) var(--bb-motion-easing-standard),
    color var(--bb-motion-duration-standard), transform var(--bb-motion-duration-fast) var(--bb-motion-easing-spring); }
.workspace-dock button[aria-current] { background: color-mix(in srgb, var(--bb-color-primary) 6%, var(--bb-color-surface)); color: var(--bb-color-primary); }
.workspace-dock button:not(:disabled):hover { background: color-mix(in srgb, currentColor 8%, var(--bb-color-surface)); }
.workspace-dock button:not(:disabled):active { transform: scale(.95); }
.workspace-dock button:disabled { opacity: .48; cursor: not-allowed; }
.workspace-dock button:focus-visible { outline: 3px solid var(--bb-color-primary); outline-offset: 2px; }
.workspace-dock .workspace-dock__sos { color: var(--bb-color-error); }
.workspace-dock__divider { width: 1px; margin-block: 8px; background: var(--bb-color-outline); }
@media (max-width: 599px) { .workspace-dock { width: 100%; justify-content: space-between; } .workspace-dock button { min-width: 0; flex: 1; padding-inline: 6px; } }
@media (prefers-reduced-motion: reduce) { .workspace-dock button { transition: none; } }
@media (forced-colors: active) { .workspace-dock button[aria-current] { outline: 2px solid Highlight; } }
</style>
