<template>
  <main class="history" dir="rtl">
    <div class="history__shell">
      <header class="history__hero">
        <span><v-icon icon="mdi-history" /> سوابق امدادگری</span>
        <h1>ردّ هر مأموریت، روشن و قابل پیگیری.</h1>
        <p>مأموریت‌های خود را مرور کنید؛ زمان هر گام از سوابق ثبت‌شدهٔ سرور خوانده می‌شود.</p>
      </header>
      <div class="history__toolbar">
        <div><h2>مأموریت‌های من</h2>
          <p v-if="history.listVerified.value">{{ formatFaNumber(history.total.value) }} مأموریت</p>
          <p v-else>{{ history.loading.value ? 'در حال بررسی شمار مأموریت‌ها…' : 'شمار مأموریت‌ها تأیید نشده است' }}</p>
        </div>
        <v-btn color="primary" variant="tonal" prepend-icon="mdi-refresh" :loading="history.loading.value"
          @click="history.load()">تازه‌سازی</v-btn>
      </div>
      <Transition :name="alertTransitionName">
        <v-alert v-if="history.error.value" type="error" variant="tonal" role="alert" class="mb-4">
          {{ history.error.value }} <v-btn variant="text" @click="history.load()">تلاش دوباره</v-btn>
        </v-alert>
      </Transition>
      <v-alert v-if="history.linkError.value" type="warning" variant="tonal" role="status" class="mb-4">
        {{ history.linkError.value }}
        <v-btn v-if="history.linkRetryable.value" variant="text" :loading="history.loading.value"
          @click="history.retryLink()">تلاش دوباره برای پیوند</v-btn>
      </v-alert>
      <v-alert v-if="history.items.value.length && !history.listVerified.value" type="warning" variant="tonal"
        role="status" class="mb-4">
        موارد نمایشی از آخرین فهرست دریافت‌شده‌اند؛ ممکن است وضعیت مأموریت‌ها تغییر کرده باشد. برای بررسی دوباره، تازه‌سازی کنید.
      </v-alert>
      <v-progress-linear v-if="history.loading.value && !history.items.value.length" indeterminate color="primary"
        aria-label="دریافت سوابق مأموریت" />
      <section v-else-if="!history.items.value.length && history.listVerified.value" class="history__empty">
        <v-icon icon="mdi-lifebuoy" size="42" color="primary" />
        <h2>هنوز مأموریتی ندارید</h2>
        <p>پیشنهادهای مأموریت را از زنگ بالای نقشه بررسی کنید.</p>
        <v-btn to="/_user/map?inbox=1" color="primary" variant="tonal">مشاهدهٔ پیشنهادها</v-btn>
      </section>
      <section v-else-if="!history.items.value.length" class="history__empty" role="status">
        نبودن مأموریت قابل تأیید نیست؛ لطفاً فهرست را دوباره تازه‌سازی کنید.
      </section>
      <div v-else class="history__grid">
        <section class="history__list" aria-label="فهرست مأموریت‌های امدادگری">
          <div class="history__items" role="region" aria-label="مأموریت‌ها؛ برای موارد بیشتر پیمایش کنید"
            :tabindex="history.items.value.length > 1 ? 0 : -1">
            <button v-for="item in history.items.value" :key="item.id" type="button" class="history__item bb-interactive"
              :class="{ 'history__item--selected': history.requestedId.value === item.id }"
              :aria-pressed="history.requestedId.value === item.id" @click="history.choose(item.id)">
              <v-icon icon="mdi-lifebuoy" color="primary" />
              <span><strong>{{ statusLabel(item.status) }}</strong><small>{{ formatFaLocaleDateTime(item.createdAt) }}</small></span>
              <v-icon v-if="item.status === 'completed'" icon="mdi-check-circle" color="success" size="20" />
            </button>
          </div>
          <div v-if="history.listVerified.value && history.totalPages.value > 1" class="history__pages">
            <v-btn icon="mdi-chevron-right" aria-label="صفحهٔ قبل" variant="text"
              :disabled="history.page.value <= 1 || history.loading.value" @click="history.load(history.page.value - 1)" />
            <span>صفحهٔ {{ formatFaNumber(history.page.value) }} از {{ formatFaNumber(history.totalPages.value) }}</span>
            <v-btn icon="mdi-chevron-left" aria-label="صفحهٔ بعد" variant="text"
              :disabled="history.page.value >= history.totalPages.value || history.loading.value" @click="history.load(history.page.value + 1)" />
          </div>
        </section>
        <section class="history__detail" aria-label="جزئیات مأموریت">
          <v-progress-linear v-if="history.detailLoading.value" indeterminate color="primary" aria-label="دریافت جزئیات" />
          <v-alert v-if="history.detailError.value" type="error" variant="tonal" role="alert">
            {{ history.detailError.value }}
            <v-btn variant="text" @click="history.retryDetail()">تلاش دوباره</v-btn>
          </v-alert>
          <Transition :name="detailTransitionName" mode="out-in">
            <div v-if="history.selected.value" :key="history.selected.value.id">
              <span class="history__eyebrow">مأموریت · {{ formatFaLocaleDateTime(history.selected.value.createdAt) }}</span>
              <h2>{{ statusLabel(history.selected.value.status) }}</h2>
              <p>آخرین به‌روزرسانی: {{ formatFaLocaleDateTime(history.selected.value.updatedAt) }}</p>
              <p>شناسهٔ پیگیری: <bdi dir="ltr">{{ history.selected.value.id }}</bdi></p>
              <p v-if="history.selected.value.cancellationReason">دلیل پایان: {{ history.selected.value.cancellationReason.labelFa || history.selected.value.cancellationReason.label }}</p>
              <p v-if="history.selected.value.rating !== null" class="history__stars" :aria-label="`امتیاز ثبت‌شده: ${history.selected.value.rating} از ۵`">
                <span aria-hidden="true">{{ stars(history.selected.value.rating) }}</span> امتیاز درخواست‌کننده
              </p>
              <MissionTimelinePanel :key="history.selected.value.id" :mission="history.selected.value" audience="user" />
            </div>
          </Transition>
        </section>
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from "vue";
import { useRoute } from "vue-router";
import { useMotion } from "@/composables/useMotion";
import { useAuthStore } from "@/stores/auth";
import { useRescuerHistory } from "@/composables/use-rescuer-history";
import MissionTimelinePanel from "@/components/mission/MissionTimelinePanel.vue";
import { statusLabel } from "@/mission/timeline-presentation";
import { formatFaLocaleDateTime } from "@/datetime/format-fa-datetime";
import { formatFaNumber } from "@/datetime/format-fa-number";
import { stars } from "@/mission/rating-presentation";

const auth = useAuthStore();
const route = useRoute();
const detailTransitionName = useMotion().transitionName("bb-motion-fade");
const alertTransitionName = useMotion().transitionName("bb-motion-rise");
const history = useRescuerHistory(computed(() => auth.accessToken), computed(() => auth.user?.id ?? null),
  () => auth.ensureSession());
onMounted(() => { void history.load(1, typeof route.query.mission === "string" ? route.query.mission : undefined); });
watch(() => auth.user?.id, () => { history.reset(); if (auth.user?.id) void history.load(1); });
onBeforeUnmount(history.reset);
</script>

<style scoped>
.history { min-height: calc(100vh - 130px); padding: clamp(18px,4vw,52px) 18px 100px; background: var(--bb-rescue-historyCanvas); }
.history__shell { max-width: 1100px; margin-inline: auto; }
.history__hero { border-radius: var(--bb-radius-card, 24px); padding: clamp(24px,4vw,44px); background: var(--bb-rescue-historyHero); color: var(--bb-rescue-historyHeroInk); }
.history__hero span { color: var(--bb-rescue-historyHeroEyebrow); font-weight: var(--bb-rescue-weight-medium); }.history__hero h1 { font-size: var(--bb-rescue-font-rescuerHero); margin: 16px 0 10px; }.history__hero p { color: var(--bb-rescue-historyHeroCopy); line-height: var(--bb-rescue-leading-heroCopy); margin: 0; }
.history__toolbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin: 30px 0 17px; }.history__toolbar h2 { font-size: 1.25rem; margin: 0; }.history__toolbar p { font-size: var(--bb-rescue-font-body); opacity: .7; margin: 4px 0 0; }
.history__grid { display: grid; grid-template-columns: minmax(250px,350px) minmax(0,1fr); gap: 18px; align-items: start; }
.history__list,.history__items { display: grid; gap: 10px; min-width: 0; }.history__item { width: 100%; display: flex; align-items: center; gap: 12px; text-align: start; font: inherit; cursor: pointer; padding: 17px; border: 1px solid var(--bb-rescue-historyRowEdge); border-radius: var(--bb-radius-nested, 16px); background: rgb(var(--v-theme-surface)); color: rgb(var(--v-theme-on-surface)); box-shadow: var(--bb-shadow-item); transition: transform .18s, border-color .18s, box-shadow .18s; }.history__item:not(:disabled):not(.history__item--selected):hover { transform: translateY(-2px); box-shadow: var(--bb-shadow-item-hover); }.history__item:focus-visible { outline: 3px solid var(--bb-rescue-historyRowFocus); }.history__item--selected { border-color: var(--bb-rescue-historyRowSelected); box-shadow: var(--bb-rescue-historyRowSelectedHalo); }.history__item span { flex: 1; display: grid; gap: 5px; min-width: 0; }.history__item small { opacity: .7; overflow-wrap: anywhere; }
.history__detail,.history__empty { border-radius: var(--bb-radius-card, 24px); background: rgb(var(--v-theme-surface)); border: 1px solid var(--bb-rescue-historyPanelEdge); padding: clamp(22px,3vw,34px); box-shadow: var(--bb-shadow-surface); }.history__detail bdi { overflow-wrap: anywhere; }.history__detail p { font-size: .84rem; opacity: .8; }.history__eyebrow { color: rgb(var(--v-theme-primary)); font-weight: var(--bb-rescue-weight-medium); font-size: var(--bb-rescue-font-caption); }.history__stars { color: var(--bb-rescue-historyStars); font-weight: var(--bb-rescue-weight-medium); }.history__stars span { font-size: 1.25rem; letter-spacing: var(--bb-rescue-tracking-historyStars); }
.history__pages { display: flex; align-items: center; justify-content: center; gap: 8px; font-size: var(--bb-rescue-font-tiny); }.history__empty { text-align: center; padding: 60px 24px; }
:global(:root.dark .history__stars) { color: var(--bb-rescue-historyStars); }
@media(max-width:780px) {
  .history__grid { grid-template-columns: 1fr; }
  .history__items { grid-template-columns: 1fr; max-height: min(42vh, 22rem); max-height: min(42dvh, 22rem); overflow-y: auto; padding: 8px 10px 12px; }
  .history__items:focus-visible { outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 2px; border-radius: var(--bb-radius-nested, 16px); }
  .history__toolbar { flex-wrap: wrap; }
}
@media (prefers-reduced-motion: reduce) { .history__item { transition: none; }.history__item:not(:disabled):not(.history__item--selected):hover { transform: none; } }

:global(:root.dark .history__item:not(.history__item--selected)) { border-color: var(--bb-rescue-historyRowEdge); }
:global(:root.dark .history__item--selected) {
  border-color: var(--bb-rescue-historyRowSelected);
  box-shadow: var(--bb-rescue-historyRowSelectedHalo);
}
</style>
