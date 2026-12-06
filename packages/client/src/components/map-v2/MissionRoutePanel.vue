<template>
  <section id="mission-route-panel" class="v2-mission-route" tabindex="-1" aria-label="برنامه‌ریزی مسیر مأموریت">
    <header class="v2-mission-route-heading">
      <div><small>مأموریت فعال · {{ sectionLabel }}</small><h2>{{ mission.section.value === 'plan' ? 'مسیر تا محل حادثه' : sectionLabel }}</h2></div>
      <v-btn v-if="mission.section.value !== 'plan'" icon="mdi-arrow-right" variant="text" aria-label="بازگشت به برنامهٔ سفر" @click="mission.closeSection()" />
      <v-btn icon="mdi-close" variant="text" aria-label="بستن پنل مسیر؛ مسیر روی نقشه می‌ماند" @click="mission.closeTool" />
    </header>
    <div class="v2-mission-route-body">
      <v-progress-linear v-if="routing.targetLoading.value || routing.loading.value" indeterminate color="primary" aria-label="دریافت مسیر مأموریت" />
      <v-alert v-if="routing.error.value || navigation.error.value || mission.saveWarning.value" type="warning" variant="tonal" role="alert">
        {{ routing.error.value || navigation.error.value || mission.saveWarning.value }}
        <v-btn v-if="!routing.target.value" variant="text" @click="routing.open()">تلاش دوباره</v-btn>
      </v-alert>
      <template v-if="mission.section.value === 'plan'">
        <template v-if="routing.selectedRoute.value">
          <div class="v2-mission-route-metrics"><strong>{{ formatRouteDistance(routing.selectedRoute.value.distance_m) }}</strong><span>{{ formatRouteDuration(routing.selectedRoute.value.duration_s) }} · تقریبی</span></div>
          <v-btn v-if="!navigation.active.value" block color="primary" :disabled="!mission.canEdit.value" @click="mission.startGuidance">شروع راهبری</v-btn>
          <v-btn v-else block color="error" variant="tonal" @click="mission.stopGuidance">توقف راهبری</v-btn>
        </template>
        <v-btn v-else block color="primary" :loading="routing.loading.value" :disabled="!mission.canEdit.value" @click="routing.findRoutes()">{{ routing.from.value ? 'محاسبهٔ دوبارهٔ مسیر' : 'دریافت موقعیت و مسیر' }}</v-btn>
        <p>وسیله: {{ transportLabels[routing.profile.value] }}</p>
        <p>مبدأ فقط پس از درخواست شما از GPS گرفته می‌شود. زمان مسیر تخمینی است، نه زمان رسیدن زنده.</p>
        <details class="mission-route__route-details"><summary>وسیله، مسیر، ایستگاه‌ها و جزئیات</summary>
          <div class="v2-mission-route-links">
            <v-btn variant="tonal" :disabled="!mission.canEdit.value" @click="mission.openSection('transport')">انتخاب وسیلهٔ دیگر</v-btn>
            <v-btn variant="tonal" :disabled="!mission.canEdit.value || !routing.routes.value.length" @click="mission.openSection('alternatives')">انتخاب مسیر دیگر</v-btn>
            <v-btn variant="tonal" :disabled="!mission.canEdit.value" @click="mission.openSection('stops')">ویرایش ایستگاه‌ها؛ {{ routing.via.value.length.toLocaleString('fa-IR') }} مورد</v-btn>
          </div>
          <details class="mission-route__advanced"><summary>مبدأ، مقصد و مراحل مسیر</summary>
            <div v-if="routing.from.value" class="mission-route__endpoint"><strong>مبدأ محاسبهٔ مسیر · نه موقعیت زنده</strong><bdi dir="ltr">{{ routing.from.value.lat.toFixed(5) }}, {{ routing.from.value.lon.toFixed(5) }}</bdi></div>
            <div v-if="routing.target.value" class="mission-route__endpoint"><strong>محل حادثه · مقصد نهایی ثابت</strong><bdi dir="ltr">{{ routing.target.value.incident.lat.toFixed(5) }}, {{ routing.target.value.incident.lon.toFixed(5) }}</bdi></div>
            <v-btn v-if="routing.from.value" variant="text" :disabled="!mission.canEdit.value" @click="routing.findRoutes(true)">به‌روزرسانی مبدأ</v-btn>
            <v-btn v-if="routing.from.value || routing.via.value.length" variant="text" color="error" :disabled="!mission.canEdit.value" @click="mission.deleteOpen.value = true">پاک‌کردن برنامهٔ مسیر</v-btn>
            <v-slider v-if="routing.selectedRoute.value" :model-value="routing.step.value" :max="routing.via.value.length + 1" :step="1" label="نمایش ایستگاه روی نقشه" :disabled="navigation.active.value" @update:model-value="emit('step', Number($event))" />
          </details>
        </details>
      </template>
      <MissionStopsEditor v-else-if="mission.section.value === 'stops'" :mission="mission" />
      <template v-else-if="mission.section.value === 'alternatives'">
        <p role="status">لمس مسیر فقط پیش‌نمایش است؛ بازگشت، مسیر قبلی را نگه می‌دارد.</p>
        <button v-for="(choice, index) in routing.routes.value" :key="index" type="button" class="v2-mission-choice" :aria-pressed="routing.selectedIndex.value === index" @click="mission.preview(index)">
          <strong>مسیر {{ (index + 1).toLocaleString('fa-IR') }}</strong><span>{{ formatRouteDuration(choice.duration_s) }} · {{ formatRouteDistance(choice.distance_m) }}</span>
          <small v-if="choice.elevation">صعود تخمینی: {{ Math.round(choice.elevation.gain_m).toLocaleString('fa-IR') }} متر · نزول تخمینی: {{ Math.round(choice.elevation.loss_m).toLocaleString('fa-IR') }} متر</small>
          <small v-else>ارتفاع: دادهٔ آفلاین برای تمام این مسیر موجود نیست.</small>
          <svg v-if="charts[index]" viewBox="0 0 240 80" preserveAspectRatio="none" aria-hidden="true"><path :d="charts[index]?.line" fill="none" stroke="currentColor" stroke-width="2" /></svg>
          <span v-if="charts[index]" class="sr-only">{{ charts[index]?.description }}</span>
        </button>
        <p v-if="routing.routes.value.some(route => route.elevation)">ارتفاع محلی تقریبی است؛ به‌تنهایی مبنای تصمیم ایمنی نیست. <a href="/terrain-attribution.html" target="_blank" rel="noopener noreferrer">منابع داده‌های ارتفاع</a></p>
        <div class="v2-mission-route-links"><v-btn variant="tonal" @click="mission.closeSection()">بازگشت بدون تغییر</v-btn><v-btn color="primary" @click="mission.acceptAlternative">تأیید این مسیر</v-btn></div>
      </template>
    </div>
  </section>
</template>
<script setup lang="ts">
import { computed } from "vue";
import MissionStopsEditor from "./MissionStopsEditor.vue";
import { formatRouteDistance, formatRouteDuration } from "@/sos/route-preview";
import { useRouteElevationCharts } from "@/sos/route-elevation-charts";
import type { MissionWorkspaceController } from "@/map-v2/use-mission-workspace";
const props = defineProps<{ mission: MissionWorkspaceController }>();
const emit = defineEmits<{ step: [index: number] }>();
const { routing, navigation } = props.mission;
const transportLabels = { car: "خودرو", bicycle: "دوچرخه", foot: "پیاده" };
const charts = useRouteElevationCharts(routing.routes, routing.profile);
const sectionLabel = computed(() => ({ plan: "برنامه‌ریزی سفر", stops: "ویرایش ایستگاه‌ها", alternatives: "مسیرهای پیشنهادی", transport: "انتخاب وسیله" })[props.mission.section.value]);
</script>
<style scoped>
.v2-mission-route { display: flex; flex-direction: column; min-height: 0; outline-offset: -3px; }
.v2-mission-route-heading { display: flex; align-items: center; gap: 8px; padding: 14px 16px; border-bottom: 1px solid var(--bb-color-outline); }
.v2-mission-route-heading > div { flex: 1; min-width: 0; } h2 { margin: 0; font-size: var(--bb-font-title); }
small, p { color: var(--bb-color-muted); } p { font-size: var(--bb-font-caption); margin: 0; line-height: 1.8; }
.v2-mission-route-body { display: grid; gap: 14px; padding: 16px; overflow-y: auto; overscroll-behavior: contain; }
.v2-mission-route-metrics { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.v2-mission-route-links { display: flex; flex-wrap: wrap; gap: 8px; padding-block: 12px; }
summary { cursor: pointer; padding-block: 12px; font-size: var(--bb-rescue-font-body); }
.mission-route__endpoint { display: grid; gap: 6px; padding-block: 12px; font-size: var(--bb-font-caption); }
.v2-mission-choice { display: grid; gap: 8px; text-align: start; padding: 14px; border: 1px solid var(--bb-color-outline); border-radius: var(--bb-radius-nested); }
.v2-mission-choice[aria-pressed="true"] { background: var(--bb-color-inset); border-color: var(--bb-color-primary); box-shadow: inset 0 0 0 1px var(--bb-color-primary); }
.v2-mission-choice:focus-visible { outline: 3px solid var(--bb-color-primary); outline-offset: 2px; }
.v2-mission-choice svg { width: 100%; height: 60px; color: var(--bb-color-primary); }
</style>
