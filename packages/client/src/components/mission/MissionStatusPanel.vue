<template>
  <v-card tag="section" elevation="3" rounded="xl" id="mission-status-panel"
    class="mission-desk__card bb-floating-card bb-map-navigation-card bb-motion-rise" aria-label="اطلاعات مأموریت" tabindex="-1">
    <div class="mission-desk__card-header">
      <h2>اطلاعات مأموریت</h2>
      <v-btn icon="mdi-close" variant="text" aria-label="بستن اطلاعات مأموریت" @click="emit('close')" />
    </div>
    <MissionBriefDetails ref="brief" :mission-id="desk.activeMission.value?.id ?? ''" :visible="visible" :managed-back="managedBack" />
  </v-card>
</template>

<script setup lang="ts">
import { ref } from "vue";
import type { useMissionDesk } from "@/composables/use-mission-desk";
import MissionBriefDetails from "./MissionBriefDetails.vue";

defineProps<{ desk: ReturnType<typeof useMissionDesk>; visible: boolean; managedBack?: boolean }>();
const brief = ref<InstanceType<typeof MissionBriefDetails> | null>(null);
defineExpose({ dismiss: () => brief.value?.dismiss() ?? false });
const emit = defineEmits<{ close: [] }>();
</script>

<style scoped>
.mission-desk__card-header { display: flex; flex: none; align-items: center; justify-content: space-between; gap: .5rem;
  margin: -.75rem -.75rem .35rem; padding: .25rem .75rem;
  border-bottom: 1px solid rgba(var(--v-theme-on-surface), .12); background: rgb(var(--v-theme-surface)); }
.mission-desk__card-header h2 { margin: 0; font-size: var(--bb-rescue-font-regular); line-height: 1.5; font-weight: var(--bb-rescue-weight-strong); }
.mission-desk__card-header :deep(.v-btn) { flex: none; width: 44px; min-width: 44px; height: 44px; }
</style>
