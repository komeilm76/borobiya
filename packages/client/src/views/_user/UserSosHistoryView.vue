<template>
  <main class="history" dir="rtl">
    <div class="history__shell">
      <header class="history__hero">
        <span class="history__eyebrow"><v-icon icon="mdi-history" size="19" /> سوابق درخواست‌های من</span>
        <h1>از درخواست تا رسیدگی، همه‌چیز روشن.</h1>
        <p>وضعیت هر درخواست را ببینید. اگر دیگر به کمک نیاز ندارید، با ثبت دلیل، آن را به‌صورت ایمن لغو کنید.</p>
      </header>
      <Transition :name="alertTransitionName">
        <v-alert v-if="history.error.value" type="error" variant="tonal" rounded="lg" role="alert" class="mt-5">
          {{ history.error.value }} <v-btn size="small" variant="text" @click="history.load()">تلاش دوباره</v-btn>
        </v-alert>
      </Transition>
      <v-alert v-if="history.linkError.value" type="warning" variant="tonal" rounded="lg" role="status" class="mt-5">
        {{ history.linkError.value }}
        <v-btn v-if="history.linkRetryable.value" size="small" variant="text" :loading="history.loading.value"
          @click="history.retryLink()">تلاش دوباره برای پیوند</v-btn>
      </v-alert>
      <div class="history__toolbar">
        <div><h2>درخواست‌های ثبت‌شده</h2>
          <p v-if="history.listVerified.value">{{ formatFaNumber(history.total.value) }} درخواست</p>
          <p v-else>{{ history.loading.value ? 'در حال بررسی شمار درخواست‌ها…' : 'شمار درخواست‌ها تأیید نشده است' }}</p>
        </div>
        <v-btn color="primary" variant="tonal" rounded="lg" prepend-icon="mdi-refresh"
          :loading="history.loading.value" @click="history.load()">تازه‌سازی</v-btn>
      </div>
      <v-alert v-if="history.items.value.length && !history.listVerified.value" type="warning" variant="tonal"
        rounded="lg" role="status" class="mb-4">
        موارد نمایشی از آخرین فهرست دریافت‌شده‌اند؛ ممکن است وضعیت آن‌ها تغییر کرده باشد. برای بررسی دوباره، تازه‌سازی کنید.
      </v-alert>
      <v-skeleton-loader v-if="history.loading.value && !history.items.value.length" type="article, actions" class="history__panel" />
      <section v-else-if="!history.items.value.length && history.listVerified.value" class="history__empty">
        <v-icon icon="mdi-text-box-search-outline" size="42" color="primary" />
        <h3>هنوز درخواستی ثبت نکرده‌اید</h3>
        <p>در زمان نیاز، دکمهٔ شناور SOS در دسترس شماست.</p>
        <v-btn to="/_user/map" color="primary" variant="tonal" rounded="lg">بازگشت به نقشه</v-btn>
      </section>
      <section v-else-if="!history.items.value.length" class="history__empty" role="status">
        نبودن درخواست قابل تأیید نیست؛ لطفاً دریافت فهرست را دوباره امتحان کنید.
      </section>
      <div v-else class="history__grid">
        <section class="history__list" aria-label="فهرست درخواست‌های امداد">
          <div class="history__items" role="region" aria-label="درخواست‌ها؛ برای موارد بیشتر پیمایش کنید"
            :tabindex="history.items.value.length > 1 ? 0 : -1">
            <button v-for="item in history.items.value" :key="item.id" type="button" class="history__item bb-interactive"
              :class="{ 'history__item--selected': history.selected.value?.id === item.id }"
              :aria-pressed="history.selected.value?.id === item.id" :disabled="history.cancellation.submitting.value"
              @click="choose(item)">
              <span class="history__item-icon"><v-icon icon="mdi-lifebuoy" size="21" /></span>
              <span class="history__item-copy">
                <strong>{{ item.description }}</strong>
                <small>{{ formatFaLocaleDateTime(item.createdAt) }}</small>
              </span>
              <v-chip size="small" :color="statusInfo(item.status).color" variant="tonal">{{ statusInfo(item.status).label }}</v-chip>
            </button>
          </div>
          <div v-if="history.listVerified.value && history.totalPages.value > 1" class="history__pages">
            <v-btn variant="text" icon="mdi-chevron-right" aria-label="صفحهٔ قبل" :disabled="history.page.value <= 1 || history.loading.value"
              @click="history.load(history.page.value - 1)" />
            <span>صفحهٔ {{ formatFaNumber(history.page.value) }} از {{ formatFaNumber(history.totalPages.value) }}</span>
            <v-btn variant="text" icon="mdi-chevron-left" aria-label="صفحهٔ بعد"
              :disabled="history.page.value >= history.totalPages.value || history.loading.value"
              @click="history.load(history.page.value + 1)" />
          </div>
        </section>

        <Transition :name="detailTransitionName" mode="out-in">
          <section v-if="history.selected.value" :key="history.selected.value.id" class="history__panel" aria-label="جزئیات درخواست">
          <div class="history__panel-head">
            <span class="history__eyebrow">پروندهٔ امداد · {{ formatFaLocaleDateTime(history.selected.value.createdAt) }}</span>
            <h2>{{ history.selected.value.description }}</h2>
            <v-chip :color="statusInfo(history.selected.value.status).color" variant="tonal" size="large">
              {{ statusInfo(history.selected.value.status).label }}
            </v-chip>
          </div>
          <div class="history__panel-body">
            <div class="history__facts">
              <div><span>شناسهٔ پیگیری</span><bdi dir="ltr">{{ history.selected.value.id }}</bdi></div>
              <div><span>مختصات ثبت‌شده</span><bdi dir="ltr">{{ history.selected.value.location.lat.toFixed(5) }}, {{ history.selected.value.location.lon.toFixed(5) }}</bdi></div>
            </div>
            <div v-if="history.selected.value.photoUrl" class="history__evidence">
              <h3><v-icon icon="mdi-image-outline" size="19" /> تصویر مستندات</h3>
              <img v-if="photoSrc" :src="photoSrc" referrerpolicy="no-referrer" alt="تصویر مستندات حادثه"
                @error="photoSrc = null; photoError = 'دسترسی به تصویر پایان یافت؛ دوباره تلاش کنید.'" />
              <v-btn v-else color="primary" variant="tonal" rounded="lg" :loading="photoLoading" @click="loadPhoto">
                نمایش تصویر ایمن
              </v-btn>
              <p v-if="photoError" class="history__hint" role="alert">{{ photoError }} <v-btn size="small" variant="text" @click="loadPhoto">تلاش دوباره</v-btn></p>
            </div>
            <v-alert v-if="history.cancellation.cancelled.value" type="info" variant="tonal" role="status" rounded="lg" class="mt-5">
              درخواست شما لغو شد؛ هر مأموریت فعال این درخواست نیز پایان یافت.
            </v-alert>
            <v-alert v-else-if="history.selected.value.status === 'cancelled_by_rescuer'" type="warning" variant="tonal" rounded="lg" class="mt-5">
              امدادگر قادر به ادامه نبوده است؛ مرکز امداد باید جایگزین معرفی کند.
            </v-alert>
            <v-alert v-if="missionError" type="warning" variant="tonal" class="mt-5" role="alert">
              {{ missionError }} <v-btn size="small" variant="text" @click="loadSelectedMission()">تلاش دوباره</v-btn>
            </v-alert>
            <div v-if="selectedMissions.length" class="history__mission-selector">
              <label for="request-mission-timeline">سابقهٔ کدام مأموریت را ببینیم؟</label>
              <select id="request-mission-timeline" v-model="timelineMissionId">
                <option v-for="mission in selectedMissions" :key="mission.id" :value="mission.id">
                  {{ formatFaLocaleDateTime(mission.createdAt) }} · {{ statusLabel(mission.status) }}
                </option>
              </select>
            </div>
            <MissionTimelinePanel v-if="selectedTimelineMission" :key="selectedTimelineMission.id"
              :mission="selectedTimelineMission" audience="user" />
            <MissionRatingPanel v-if="selectedTimelineMission" :mission="selectedTimelineMission" />
            <MissionLivePanel v-if="selectedMission" :mission="selectedMission"
              :center="[history.selected.value.location.lon, history.selected.value.location.lat]" />
            <div class="history__actions">
              <p v-if="history.canCancelSelected.value">اگر هنوز به کمک نیاز دارید، درخواست را باز بگذارید.</p>
              <v-btn v-if="history.canCancelSelected.value" variant="outlined" color="error" rounded="lg"
                prepend-icon="mdi-close-circle-outline" :disabled="!history.listVerified.value" @click="history.cancellation.show()">
                لغو این درخواست
              </v-btn>
              <p v-else-if="history.selected.value.status !== 'cancelled_by_rescuer'" class="history__hint">
                این درخواست دیگر قابل لغو نیست.
              </p>
            </div>
          </div>
          </section>
        </Transition>
      </div>
    </div>
    <SosCancellationDialog :cancellation="history.cancellation" />
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useMotion } from "@/composables/useMotion";
import type { Mission, SosRequest, SosRequestStatus } from "@shared/index";
import MissionLivePanel from "@/components/mission/MissionLivePanel.vue";
import MissionTimelinePanel from "@/components/mission/MissionTimelinePanel.vue";
import MissionRatingPanel from "@/components/mission/MissionRatingPanel.vue";
import { statusLabel } from "@/mission/timeline-presentation";
import { listRequesterMissions } from "@/api/mission";
import SosCancellationDialog from "@/components/sos/SosCancellationDialog.vue";
import { getSosPhotoSrc } from "@/api/admin-sos";
import { useSosHistory } from "@/composables/use-sos-history";
import { useAuthStore } from "@/stores/auth";
import { formatFaLocaleDateTime } from "@/datetime/format-fa-datetime";
import { formatFaNumber } from "@/datetime/format-fa-number";

const auth = useAuthStore();
const route = useRoute();
const detailTransitionName = useMotion().transitionName("bb-motion-fade");
const alertTransitionName = useMotion().transitionName("bb-motion-rise");
const history = useSosHistory(computed(() => auth.accessToken), computed(() => auth.user?.id ?? null),
  () => auth.ensureSession());
const selectedMissions = ref<Mission[]>([]);
const timelineMissionId = ref<string | null>(null);
const selectedTimelineMission = computed(() => selectedMissions.value.find((mission) => mission.id === timelineMissionId.value) ?? null);
const selectedMission = computed(() => selectedMissions.value.find((mission) =>
  ["pending", "on_the_way", "arrived", "in_progress"].includes(mission.status)) ?? null);
const missionError = ref<string | null>(null);
let missionGeneration = 0;
async function loadSelectedMission() {
  const id = history.selected.value?.id;
  const token = auth.accessToken;
  const owner = auth.user?.id;
  const generation = ++missionGeneration;
  selectedMissions.value = [];
  timelineMissionId.value = null;
  missionError.value = null;
  if (!id || !token || !owner) return;
  try {
    const all: Mission[] = [];
    for (let page = 1; ; page++) {
      const result = await listRequesterMissions(token, page, id);
      if (generation !== missionGeneration || auth.user?.id !== owner || history.selected.value?.id !== id) return;
      all.push(...result.items);
      if (page >= result.totalPages) break;
    }
    selectedMissions.value = all;
    timelineMissionId.value = all[0]?.id ?? null;
  } catch {
    if (generation === missionGeneration) missionError.value = "سابقهٔ مأموریت‌ها بارگذاری نشد.";
  }
}
const photoSrc = ref<string | null>(null);
const photoLoading = ref(false);
const photoError = ref<string | null>(null);
let photoGeneration = 0;
const statuses: Record<SosRequestStatus, { label: string; color: string }> = {
  pending: { label: "در انتظار بررسی", color: "warning" },
  dispatched: { label: "در انتظار امدادگر", color: "info" },
  accepted: { label: "مأموریت پذیرفته شد", color: "primary" },
  completed: { label: "پایان یافته", color: "success" },
  cancelled_by_requester: { label: "لغو شده توسط شما", color: "grey" },
  cancelled_by_rescuer: { label: "در انتظار جایگزین", color: "error" },
  expired: { label: "منقضی شده", color: "grey" }
};
function statusInfo(status: SosRequestStatus) { return statuses[status]; }
function choose(item: SosRequest) { history.choose(item); clearPhoto(); }
function clearPhoto() { ++photoGeneration; photoSrc.value = null; photoLoading.value = false; photoError.value = null; }
async function loadPhoto() {
  const id = history.selected.value?.id;
  const token = auth.accessToken;
  if (!id || !token || photoLoading.value) return;
  const current = ++photoGeneration;
  photoLoading.value = true;
  photoError.value = null;
  try {
    const src = await getSosPhotoSrc(id, token);
    if (current === photoGeneration && auth.accessToken && history.selected.value?.id === id) photoSrc.value = src;
  } catch {
    if (current === photoGeneration) photoError.value = "دریافت تصویر ممکن نشد.";
  } finally {
    if (current === photoGeneration) photoLoading.value = false;
  }
}
onMounted(() => { void history.load(1, typeof route.query.request === "string" ? route.query.request : undefined); });
watch(() => auth.user?.id, () => { ++missionGeneration; selectedMissions.value = []; timelineMissionId.value = null; clearPhoto(); history.reset(); if (auth.user?.id) void history.load(); }, { flush: "sync" });
watch(() => history.selected.value?.id, () => { clearPhoto(); void loadSelectedMission(); });
watch(() => [history.selected.value?.status, auth.accessToken] as const, () => { void loadSelectedMission(); });
watch(() => history.cancellation.cancelled.value, (value) => { if (value) history.markCancelled(); });
onBeforeUnmount(() => { ++missionGeneration; clearPhoto(); history.reset(); });
</script>

<style scoped>
.history { min-height: calc(100vh - 130px); padding: clamp(18px,4vw,52px) 18px 100px; background: var(--bb-rescue-historyCanvas); color: rgb(var(--v-theme-on-background)); }
.history__shell { max-width: 1210px; margin-inline: auto; }
.history__hero { border-radius: var(--bb-radius-card, 24px); padding: clamp(24px,4vw,44px); background: var(--bb-rescue-historyHero); color: var(--bb-rescue-historyHeroInk); box-shadow: var(--bb-shadow-hero); }
.history__eyebrow { display: inline-flex; align-items: center; gap: 7px; font-size: .83rem; font-weight: var(--bb-rescue-weight-emphasized); color: var(--bb-rescue-historyHeroEyebrow); }
.history__hero h1 { font-size: var(--bb-rescue-font-requesterHero); font-weight: var(--bb-rescue-weight-display); line-height: var(--bb-rescue-leading-heroTitle); margin: 16px 0 10px; }
.history__hero p { max-width: 610px; color: var(--bb-rescue-historyHeroCopy); line-height: var(--bb-rescue-leading-heroCopy); margin: 0; }
.history__toolbar { display: flex; align-items: center; justify-content: space-between; gap: 15px; margin: 31px 0 17px; }
.history__toolbar h2 { margin: 0; font-size: 1.23rem; font-weight: var(--bb-rescue-weight-strong); }.history__toolbar p { margin: 3px 0 0; opacity: .69; font-size: var(--bb-rescue-font-body); }
.history__grid { display: grid; grid-template-columns: minmax(275px,400px) minmax(0,1fr); gap: 18px; align-items: start; }
.history__list,.history__items { display: grid; gap: 10px; min-width: 0; }
.history__item { width: 100%; display: flex; align-items: center; gap: 12px; text-align: start; font: inherit; color: inherit; cursor: pointer; background: rgb(var(--v-theme-surface)); border: 1px solid var(--bb-rescue-historyRowEdge); border-radius: var(--bb-radius-nested, 16px); padding: 17px; box-shadow: var(--bb-shadow-item); transition: transform .18s,border-color .18s,box-shadow .18s; }
.history__item:not(:disabled):not(.history__item--selected):hover { transform: translateY(-2px); box-shadow: var(--bb-shadow-item-hover); }.history__item:focus-visible { outline: 3px solid var(--bb-rescue-historyRowFocus); outline-offset: 2px; }.history__item:disabled { cursor: wait; }
.history__item--selected { border-color: var(--bb-rescue-historyRowSelected); box-shadow: var(--bb-rescue-historyRowSelectedHalo); }
.history__item-icon { flex: 0 0 37px; display: grid; place-items: center; height: 37px; border-radius: 11px; background: var(--bb-rescue-historyIconFill); color: rgb(var(--v-theme-primary)); }
.history__item-copy { display: grid; gap: 6px; min-width: 0; flex: 1; }.history__item-copy strong { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: .89rem; }.history__item-copy small { opacity: .65; font-size: var(--bb-rescue-font-caption); }
.history__pages { display: flex; justify-content: center; align-items: center; gap: 8px; font-size: .81rem; }
.history__panel,.history__empty { border-radius: var(--bb-radius-card, 24px); background: rgb(var(--v-theme-surface)); border: 1px solid var(--bb-rescue-historyPanelEdge); box-shadow: var(--bb-shadow-surface); }
.history__panel { overflow: hidden; }.history__panel-head { padding: clamp(22px,3vw,34px); background: var(--bb-rescue-historyPanelAccent); border-bottom: 1px solid var(--bb-rescue-historyDivider); }.history__panel-head .history__eyebrow { color: rgb(var(--v-theme-primary)); }
.history__panel-head h2 { margin: 12px 0 14px; font-size: var(--bb-rescue-font-caseTitle); line-height: 1.6; overflow-wrap: anywhere; }
.history__panel-body { padding: clamp(22px,3vw,34px); }.history__facts { display: grid; gap: 10px; }.history__facts div { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; padding: 12px 0; border-bottom: 1px solid var(--bb-rescue-historyDivider); font-size: var(--bb-rescue-font-body); }.history__facts span { opacity: .7; }.history__facts bdi { overflow-wrap: anywhere; }
.history__evidence { padding-top: 20px; }.history__evidence h3 { display: flex; align-items: center; gap: 8px; font-size: var(--bb-rescue-font-regular); margin-bottom: 14px; }.history__evidence img { display: block; width: 100%; max-height: 370px; object-fit: contain; border-radius: var(--bb-radius-nested, 16px); background: var(--bb-rescue-historyEvidenceFill); }
.history__mission-selector { display: grid; gap: 8px; margin-top: 22px; font-size: var(--bb-rescue-font-caption); font-weight: var(--bb-rescue-weight-medium); }
.history__mission-selector select { width: 100%; padding: 11px; border: 1px solid var(--bb-rescue-historySelectEdge); border-radius: 10px; background: rgb(var(--v-theme-surface)); color: rgb(var(--v-theme-on-surface)); }
.history__actions { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 15px; padding-top: 24px; }.history__actions p { margin: 0; font-size: .83rem; opacity: .74; }.history__hint { font-size: var(--bb-rescue-font-tiny); opacity: .74; }
.history__empty { text-align: center; padding: 62px 24px; }.history__empty h3 { margin: 16px 0 5px; }.history__empty p { opacity: .72; }
@media(max-width:880px) { .history__grid { grid-template-columns: 1fr; }.history__items { grid-template-columns: repeat(2,minmax(0,1fr)); } }
@media(max-width:780px) {
  .history__items { grid-template-columns: 1fr; max-height: min(42vh, 22rem); max-height: min(42dvh, 22rem); overflow-y: auto; padding: 8px 10px 12px; }
  .history__items:focus-visible { outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 2px; border-radius: var(--bb-radius-nested, 16px); }
  .history__toolbar { flex-wrap: wrap; }
}
@media(max-width:530px) { .history__item { flex-wrap: wrap; }.history__item .v-chip { margin-inline-start: 49px; } }
@media (prefers-reduced-motion: reduce) { .history__item { transition: none; }.history__item:not(:disabled):not(.history__item--selected):hover { transform: none; } }

:global(:root.dark .history__item:not(.history__item--selected)) { border-color: var(--bb-rescue-historyRowEdge); }
:global(:root.dark .history__item--selected) {
  border-color: var(--bb-rescue-historyRowSelected);
  box-shadow: var(--bb-rescue-historyRowSelectedHalo);
}
</style>
