<template>
  <div class="network-status-icon" :class="[`network-status-icon--${monitor.status.value}`, { 'network-status-icon--expanded': expanded }]"
    :title="presentation.label">
    <span class="network-status-icon__dot" aria-hidden="true" />
    <span :class="expanded ? 'network-status-icon__label' : 'sr-only'" role="status" aria-live="polite" aria-atomic="true">{{ presentation.label }}</span>
    <button v-if="expanded && monitor.status.value === 'unavailable'" type="button" class="network-status-icon__retry"
      @click="monitor.check()">بررسی دوباره</button>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from "vue";
import { createNetworkStatusMonitor, NETWORK_STATUS_PRESENTATION } from "@/composables/network-status";

defineProps<{ expanded?: boolean }>();
const monitor = createNetworkStatusMonitor();
const presentation = computed(() => NETWORK_STATUS_PRESENTATION[monitor.status.value]);
onMounted(monitor.start);
onBeforeUnmount(monitor.stop);
</script>

<style scoped>
.network-status-icon { display: inline-flex; flex: 0 0 auto; align-items: center; justify-content: center; width: 12px; height: 12px; }
.network-status-icon__dot {
  display: block; width: 10px; height: 10px; border-radius: 50%;
  background: rgb(var(--v-theme-info));
  border: 1px solid rgba(var(--v-theme-on-surface), 0.35);
  box-shadow: 0 0 0 2px rgb(var(--v-theme-surface));
}
.network-status-icon--reachable .network-status-icon__dot { background: rgb(var(--v-theme-success)); }
.network-status-icon--unavailable .network-status-icon__dot { background: rgb(var(--v-theme-warning)); }
.network-status-icon--offline .network-status-icon__dot { background: rgb(var(--v-theme-error)); }
.network-status-icon--expanded { justify-content: flex-start; gap: .7rem; width: 100%; min-height: 44px;
  padding: .65rem .8rem; border: 1px solid var(--bb-color-outline); border-radius: 12px;
  background: var(--bb-color-inset); }
.network-status-icon--expanded .network-status-icon__dot { flex: none; }
.network-status-icon__label { flex: 1; min-width: 0; line-height: 1.55; font-size: .82rem; }
.network-status-icon__retry { flex: none; min-height: 44px; padding-inline: .5rem; border-radius: 8px;
  color: rgb(var(--v-theme-primary)); font: inherit; font-weight: 750; cursor: pointer; }
.network-status-icon__retry:focus-visible { outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
</style>
