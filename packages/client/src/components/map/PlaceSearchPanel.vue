<template>
  <v-card
    class="place-search bb-floating-card"
    elevation="2"
    rounded="xl"
    :class="{ 'place-search--active': api.results.value.length > 0, 'place-search--warn': api.loading.value,
      'place-search--error': api.failed.value, 'place-search--compact': compact }"
    aria-label="جست‌وجوی مکان"
  >
    <div v-if="!compact" class="place-search__body">
      <span class="place-search__indicator" aria-hidden="true" />
      <div class="place-search__copy">
        <h2 class="place-search__headline">جست‌وجوی مکان</h2>
        <p class="place-search__detail">
          {{ !ready ? 'پس از بارگذاری نقشه می‌توانید مکان جست‌وجو کنید.'
            : api.scope.value === 'viewport' ? 'فقط محدودهٔ دید؛ با جابه‌جایی نقشه نتایج تازه می‌شود.'
              : 'در سراسر محدودهٔ نصب‌شدهٔ نقشه.' }}
        </p>
      </div>
    </div>
    <form class="place-search__form" role="search" @submit.prevent="api.run(api.mapActive.value)">
      <v-text-field
        :model-value="api.term.value"
        :label="compact ? undefined : 'نام مکان یا خیابان'"
        :placeholder="compact ? 'نام مکان یا خیابان' : 'حداقل ۲ حرف'"
        aria-label="نام مکان یا خیابان"
        density="compact"
        variant="outlined"
        rounded="lg"
        hide-details
        autocomplete="off"
        maxlength="200"
        :disabled="!ready"
        :loading="api.loading.value"
        @update:model-value="api.update(String($event ?? ''))"
        @focus="$emit('focus')"
        @keydown.esc="api.clear()"
      >
        <template #append-inner>
          <v-btn
            v-if="api.term.value"
            icon="mdi-close"
            variant="text"
            size="small"
            aria-label="پاک کردن جست‌وجو"
            @click="api.clear()"
          />
        </template>
      </v-text-field>
    </form>
    <div v-if="resultsVisible" class="place-search__content" :class="{ 'place-search__content--expanded': compact }"
      role="region" aria-label="نتایج و وضعیت جست‌وجو"
      :tabindex="api.term.value.trim().length >= 2 ? 0 : -1">
      <div v-if="api.term.value.trim().length >= 2" class="place-search__results">
        <p v-if="api.loading.value && !api.results.value.length" class="place-search__feedback" role="status">در حال جست‌وجو…</p>
        <div v-else-if="api.failed.value && !api.results.value.length" class="place-search__feedback" role="alert">
          <p>جست‌وجوی مکان انجام نشد؛ کمی بعد دوباره تلاش کنید یا محدوده را تغییر دهید.</p>
          <v-btn size="small" variant="tonal" color="primary" rounded="lg" @click="api.retry()">تلاش دوباره</v-btn>
        </div>
        <p v-else-if="api.searched.value && !api.results.value.length" class="place-search__feedback" role="status">
          مکانی در این محدوده پیدا نشد.
        </p>
        <template v-else-if="api.results.value.length">
          <p v-if="api.loading.value" class="place-search__feedback" role="status">در حال به‌روزرسانی این محدوده؛ فقط نتایج داخل محدوده باقی می‌مانند.</p>
          <div v-else-if="api.failed.value" class="place-search__feedback" role="alert">
            <p>به‌روزرسانی ناموفق بود؛ نتایج قبلیِ داخل همین محدوده در دسترس‌اند.</p>
            <v-btn size="small" variant="tonal" color="primary" rounded="lg" @click="api.retry()">تلاش دوباره</v-btn>
          </div>
          <p v-else class="place-search__feedback" role="status">نتایج را از فهرست انتخاب کنید یا همه را روی نقشه ببینید.</p>
          <v-btn v-if="api.results.value.length" class="place-search__show-results" size="small" variant="tonal" color="primary"
            rounded="lg" @click="$emit('show-all')">نمایش نتایج روی نقشه</v-btn>
          <ul aria-label="نتایج جست‌وجوی مکان" role="list">
            <li v-for="place in api.results.value" :key="place.placeId">
              <button
                type="button"
                class="place-search__result"
                :class="{ 'place-search__result--selected': api.selectedPlaceId.value === place.placeId }"
                :aria-pressed="api.selectedPlaceId.value === place.placeId"
                @click="$emit('select', place)"
              >
                <span class="place-search__result-title">
                  <strong>{{ place.name }}</strong>
                  <small v-if="api.selectedPlaceId.value === place.placeId">انتخاب‌شده</small>
                </span>
                <span class="place-search__address">{{ place.address }}</span>
                <small v-if="distanceLabel(place)" class="place-search__distance">{{ distanceCaption }} · {{ distanceLabel(place) }}</small>
              </button>
              <div v-if="(tripActions || missionActions) && api.selectedPlaceId.value === place.placeId" class="place-search__trip-actions"
                role="group" :aria-label="`اقدام برای ${place.name}`">
                <template v-if="tripActions">
                  <v-btn size="small" variant="tonal" color="primary" @click="$emit('set-origin', place)">مبدأ</v-btn>
                  <v-btn size="small" variant="tonal" color="primary" @click="$emit('set-destination', place)">مقصد</v-btn>
                  <v-btn size="small" variant="text" color="primary" @click="$emit('share-place', place)">اشتراک‌گذاری</v-btn>
                </template>
                <v-btn v-if="missionActions" size="small" variant="tonal" color="primary"
                  @click="$emit('suggest-mission-stop', place)">افزودن ایستگاه میانی</v-btn>
              </div>
            </li>
          </ul>
        </template>
      </div>
      <div v-if="api.failed.value && api.diagnostic.value && api.term.value.trim().length >= 2"
        class="place-search__diagnostic" role="group" aria-label="گزارش خطای جست‌وجو">
        <p v-if="api.diagnostic.value.includes('LIMIT_5_ACCEPTED')">جست‌وجو با تنظیمات فعلی کامل نشد؛ نتایج ناقص نمایش داده نمی‌شوند. اگر مشکل ادامه داشت، گزارش فنی را برای پشتیبانی بفرستید.</p>
        <p v-else-if="api.diagnostic.value.includes('LIMIT_5_REJECTED')">سرویس جست‌وجو این درخواست را نمی‌پذیرد؛ اگر مشکل ادامه داشت، گزارش فنی را برای پشتیبانی بفرستید.</p>
        <p v-else-if="api.diagnostic.value.includes('invalid_geocode_query')">درخواست جست‌وجو پذیرفته نشد. محدوده یا واژهٔ جست‌وجو را تغییر دهید؛ اگر مشکل ادامه داشت، گزارش فنی را برای پشتیبانی بفرستید.</p>
        <p v-else-if="api.diagnostic.value.includes('geocoding_unavailable')">سرویس جست‌وجوی مکان فعلاً در دسترس نیست؛ کمی بعد دوباره تلاش کنید.</p>
        <p v-else-if="api.diagnostic.value.includes('MAP_BOUNDS_UNAVAILABLE')">نقشه هنوز آماده نیست؛ پس از بارگذاری آن دوباره تلاش کنید.</p>
        <details class="place-search__diagnostic-details">
          <summary>جزئیات فنی برای پشتیبانی</summary>
          <p>گزارش خطا (بدون متن جست‌وجو یا مختصات):</p>
          <code dir="ltr">{{ api.diagnostic.value }}</code>
          <v-btn class="place-search__copy-report" variant="text" prepend-icon="mdi-content-copy" @click="copyDiagnostic">کپی گزارش</v-btn>
          <small v-if="copyStatus" role="status">{{ copyStatus === 'copied' ? 'گزارش کپی شد.' : 'کپی خودکار ممکن نیست؛ متن بالا را لمس طولانی کنید و کپی کنید.' }}</small>
        </details>
      </div>
    </div>
  </v-card>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import type { GeocodeResult } from "@shared/index";
import { formatDistanceFa, haversineMetres, type LatLon } from "@/geo/distance";
import type { usePlaceSearch } from "@/composables/use-place-search";

const props = withDefaults(defineProps<{
  api: ReturnType<typeof usePlaceSearch>;
  ready: boolean;
  compact?: boolean;
  resultsVisible?: boolean;
  distanceOrigin?: LatLon | null;
  distanceCaption?: string;
  tripActions?: boolean;
  missionActions?: boolean;
}>(), { compact: false, resultsVisible: true, distanceOrigin: null, distanceCaption: "از موقعیت شما", tripActions: false, missionActions: false });
const copyStatus = ref<"copied" | "manual" | null>(null);
watch(() => props.api.diagnostic.value, () => { copyStatus.value = null; });
async function copyDiagnostic(): Promise<void> {
  const report = props.api.diagnostic.value;
  if (!report) return;
  try {
    await navigator.clipboard.writeText(report);
    copyStatus.value = "copied";
  } catch {
    // HTTP LAN pages may not have the secure-context clipboard API. Keep a
    // selectable on-screen report for Android Chrome's long-press copy action.
    copyStatus.value = "manual";
  }
}
defineEmits<{
  select: [place: GeocodeResult];
  'show-all': [];
  focus: [];
  'set-origin': [place: GeocodeResult];
  'set-destination': [place: GeocodeResult];
  'share-place': [place: GeocodeResult];
  'suggest-mission-stop': [place: GeocodeResult];
}>();
function distanceLabel(place: GeocodeResult): string | null {
  const origin = props.distanceOrigin;
  return origin ? formatDistanceFa(haversineMetres(origin, { lat: place.lat, lon: place.lon })) : null;
}
</script>

<style scoped>
.place-search {
  container-type: inline-size;
  display: flex; flex-direction: column; min-height: 0; overflow: hidden;
  padding: 0.6rem 0.85rem;
  border: 1px solid rgba(25, 53, 54, 0.09);
  background: rgba(var(--v-theme-surface), 0.95);
  backdrop-filter: blur(10px);
}

.place-search--compact {
  width: 100%; height: 100%; min-width: 0; overflow: visible;
  padding: 0; border: 0; background: transparent !important; box-shadow: none !important;
}
.place-search--compact .place-search__form {
  flex: 0 0 auto; width: 100%; min-width: 0; box-sizing: border-box;
  margin-top: 0; padding-inline: .25rem;
}
.place-search--compact .place-search__form :deep(.v-input) { width: 100%; min-width: 0; }
.place-search--compact .place-search__form :deep(.v-field) {
  min-height: 48px; border-radius: .85rem; background: rgb(var(--v-theme-surface));
}
.place-search--compact .place-search__form :deep(.v-field__outline) { border-radius: .85rem; }
.place-search--compact .place-search__content--expanded {
  flex: 1 1 auto; min-width: 0; max-height: none; margin: .55rem .25rem 0;
}
.place-search__body { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: 0.65rem 0.85rem; }
.place-search__indicator { flex: 0 0 auto; width: 0.65rem; height: 0.65rem; border-radius: 50%; background: #7d9291; }
.place-search--active .place-search__indicator { background: #1f8a5b; box-shadow: 0 0 0 4px rgba(31, 138, 91, 0.18); }
.place-search--warn .place-search__indicator { background: #c57b14; box-shadow: none; }
.place-search--error .place-search__indicator { background: #b3261e; box-shadow: none; }
.place-search__copy { min-width: 0; flex: 1 1 9rem; }
.place-search__headline { margin: 0; color: #173b3c; font-size: 0.86rem; font-weight: 800; line-height: 1.4; }
.place-search__detail { margin: 0.12rem 0 0; color: #536d6c; font-size: 0.82rem; line-height: 1.55; overflow-wrap: anywhere; }
.place-search__actions { display: flex; align-items: center; margin-inline-start: auto; }
.place-search__form { flex: none; margin-top: 0.75rem; }
.place-search__form :deep(.v-input) { width: 100%; min-width: 0; }
/* The map action is visually compact inside the field, with a 40px tap target. */
.place-search__show-all { flex: none; min-width: 40px; width: 40px; min-height: 40px; height: 40px; padding: 0; }
.place-search__show-all :deep(.v-icon) { font-size: 18px; }
.place-search__show-results { width: 100%; min-height: 40px; margin: .25rem 0 .5rem; }
.place-search__diagnostic { margin-top: 0.6rem; padding: 0.5rem; border-radius: 0.5rem; background: rgba(var(--v-theme-error), 0.09); }
.place-search__diagnostic p { margin: 0 0 0.25rem; }
.place-search__diagnostic-details summary { display: list-item; min-height: 44px; padding-block: .55rem; cursor: pointer; font-weight: 600; }
.place-search__diagnostic-details summary:focus-visible { outline: 2px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
.place-search__diagnostic code { display: block; direction: ltr; text-align: start; user-select: text; overflow-wrap: anywhere; font-size: 0.8rem; }
.place-search__diagnostic small { display: block; }
.place-search__copy-report { min-height: 44px; }
.place-search__content { flex: 0 1 auto; min-height: 0; max-height: min(17rem, 40dvh); margin-top: .5rem;
  overflow-y: auto; overscroll-behavior: contain; scrollbar-gutter: stable; }
.place-search__content:empty { margin-top: 0; }
.place-search__content:focus-visible { outline: 2px solid rgb(var(--v-theme-primary)); outline-offset: -2px; }
.place-search__results { min-height: 0; }
.place-search__feedback { margin: 0.35rem 0.25rem 0.5rem; color: #536d6c; font-size: 0.82rem; line-height: 1.6; }
.place-search__feedback p { margin: 0 0 0.5rem; }
.place-search__results ul { margin: 0; padding: 0; list-style: none; }
.place-search__results li + li { margin-top: 0.3rem; }
.place-search__result {
  display: block; width: 100%; border: 1px solid rgba(var(--v-theme-on-surface), 0.12);
  border-radius: var(--bb-radius-nested, 16px); padding: 0.55rem 0.7rem;
  text-align: start; color: rgb(var(--v-theme-on-surface)); background: rgba(var(--v-theme-surface), 0.75);
  cursor: pointer; overflow-wrap: anywhere;
}
.place-search__result:hover, .place-search__result:focus-visible { background: rgba(var(--v-theme-primary), 0.12); }
.place-search__result:focus-visible { outline: 2px solid rgb(var(--v-theme-primary)); outline-offset: -2px; }
.place-search__result--selected { border-color: rgb(var(--v-theme-primary)); background: rgba(var(--v-theme-primary), 0.12); }
.place-search__result-title { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 0.25rem 0.5rem; }
.place-search__result-title strong { font-size: 0.82rem; line-height: 1.5; }
.place-search__result-title small { color: rgb(var(--v-theme-primary)); font-size: 0.82rem; font-weight: 700; }
.place-search__address { display: block; color: #536d6c; font-size: 0.82rem; line-height: 1.55; }
.place-search__distance { display: block; margin-top: .25rem; color: rgb(var(--v-theme-primary)); font-size: .8rem; font-weight: 700; }
.place-search__trip-actions { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .25rem; margin-top: .25rem; }
.place-search__trip-actions :deep(.v-btn) { min-width: 0; min-height: 38px; height: auto; padding-inline: .25rem; font-size: .8rem; white-space: normal; }
.place-search__trip-actions :deep(.v-btn__content) { white-space: normal; text-align: center; }

@container (max-width: 380px) {
  .place-search__body { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: start; }
  .place-search__indicator { margin-top: 0.35rem; }
  .place-search__actions { grid-column: 1 / -1; width: 100%; min-width: 0; margin-inline-start: 0; }
  .place-search__actions :deep(.v-btn) { flex: 1 1 100%; min-width: 0; min-height: 44px; height: auto; white-space: normal; }
  .place-search__actions :deep(.v-btn__content) { white-space: normal; overflow-wrap: anywhere; text-align: center; }
}

:global(:root.dark .place-search) { background: rgba(var(--v-theme-surface), 0.95); }
:global(:root.dark .place-search__headline) { color: #edf5f2; }
:global(:root.dark .place-search__detail), :global(:root.dark .place-search__feedback), :global(:root.dark .place-search__address) { color: var(--bb-color-muted); }
@media (forced-colors: active) {
  .place-search__indicator { outline: 1px solid CanvasText; }
  .place-search__result--selected { outline: 2px solid Highlight; outline-offset: -2px; }
}

:global(:root.dark .place-search__result:not(.place-search__result--selected)) {
  background: var(--bb-color-inset);
  border-color: var(--bb-color-outline);
}
:global(:root.dark .place-search__result:hover),
:global(:root.dark .place-search__result:focus-visible) { background: rgba(var(--v-theme-primary), .18); }
</style>
