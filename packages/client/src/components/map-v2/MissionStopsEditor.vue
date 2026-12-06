<template>
  <section aria-label="ویرایش ایستگاه‌های میانی" class="v2-mission-stops">
    <p>حداکثر ۶ ایستگاه؛ محل حادثه مقصد نهایی می‌ماند.</p>
    <v-btn variant="tonal" color="primary" :disabled="!mission.canEdit.value || routing.via.value.length >= 6" @click="mission.togglePick">
      {{ mission.picking.value ? 'لغو انتخاب روی نقشه' : 'افزودن نقطه از نقشه' }}
    </v-btn>
    <details class="mission-route__manual"><summary>ورود دستی مختصات</summary>
      <form class="v2-mission-coordinates" @submit.prevent="addTyped">
        <v-text-field v-model="lat" inputmode="decimal" label="عرض جغرافیایی ایستگاه" variant="outlined" density="compact" hide-details :disabled="!mission.canEdit.value" />
        <v-text-field v-model="lon" inputmode="decimal" label="طول جغرافیایی ایستگاه" variant="outlined" density="compact" hide-details :disabled="!mission.canEdit.value" />
        <v-btn type="submit" color="primary" variant="tonal" :disabled="!mission.canEdit.value || routing.via.value.length >= 6">افزودن مختصات</v-btn>
      </form>
    </details>
    <p v-if="error" role="alert" class="text-error">{{ error }}</p>
    <ol class="mission-route__stop-list">
      <li v-for="(point, index) in routing.via.value" :key="index">
        <span>ایستگاه {{ (index + 1).toLocaleString('fa-IR') }}: <bdi dir="ltr">{{ point.lat.toFixed(5) }}, {{ point.lon.toFixed(5) }}</bdi></span>
        <div class="v2-mission-stop-actions">
          <v-btn icon="mdi-arrow-up" size="small" variant="text" :aria-label="`جابه‌جایی ایستگاه ${index + 1} به قبل`" :disabled="!mission.canEdit.value || index === 0" @click="routing.moveWaypoint(index, index - 1)" />
          <v-btn icon="mdi-arrow-down" size="small" variant="text" :aria-label="`جابه‌جایی ایستگاه ${index + 1} به بعد`" :disabled="!mission.canEdit.value || index === routing.via.value.length - 1" @click="routing.moveWaypoint(index, index + 1)" />
          <v-btn icon="mdi-close" size="small" variant="text" :aria-label="`حذف ایستگاه ${index + 1}`" :disabled="!mission.canEdit.value" @click="routing.removeWaypoint(index)" />
        </div>
      </li>
    </ol>
    <v-switch v-if="routing.via.value.length" :model-value="routing.optimize.value" label="بهینه‌سازی ترتیب ایستگاه‌ها" :disabled="!mission.canEdit.value" hide-details color="primary" @update:model-value="routing.setOptimize(Boolean($event))" />
    <p v-if="!routing.via.value.length" role="status">هنوز ایستگاهی اضافه نشده است.</p>
  </section>
</template>
<script setup lang="ts">
import { ref } from "vue";
import type { MissionWorkspaceController } from "@/map-v2/use-mission-workspace";
const props = defineProps<{ mission: MissionWorkspaceController }>();
const routing = props.mission.routing;
const lat = ref(""), lon = ref(""), error = ref("");
function addTyped(): void {
  if (!lat.value.trim() || !lon.value.trim() || !props.mission.addStop(Number(lat.value), Number(lon.value))) {
    error.value = "مختصات معتبر WGS84 وارد کنید؛ وضعیت مأموریت و سقف ۶ ایستگاه را بررسی کنید."; return;
  }
  lat.value = ""; lon.value = ""; error.value = "";
}
</script>
<style scoped>
.v2-mission-stops { display: grid; gap: 12px; }
p { margin: 0; color: var(--bb-color-muted); font-size: var(--bb-font-caption); }
.v2-mission-coordinates { display: grid; gap: 10px; padding-block: 12px; }
.mission-route__stop-list { padding: 0; list-style: none; display: grid; gap: 8px; }
.mission-route__stop-list li { padding: 10px; border-radius: var(--bb-radius-nested); background: var(--bb-color-inset); overflow-wrap: anywhere; }
.v2-mission-stop-actions { display: flex; justify-content: end; gap: 4px; }
.v2-mission-stop-actions :deep(.v-btn) { min-width: 44px; min-height: 44px; }
summary { cursor: pointer; padding-block: 10px; }
</style>
