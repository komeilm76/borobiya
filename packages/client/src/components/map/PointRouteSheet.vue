<template>
  <!-- The same nonmodal point -> travel flow on phones, tablets and desktops. -->
  <Transition :name="sheetTransitionName">
  <section v-if="api.point.value && api.sheetOpen.value && !choicesOpen && !pickingOrigin"
    class="point-route-shell" :class="{ 'point-route-shell--expanded': step === 'plan' }"
    role="region" aria-label="مقصد و برنامه‌ریزی سفر" @keydown.esc.stop.prevent="onEscape">
    <v-card id="map-point-route-sheet" class="point-route bb-floating-card bb-map-navigation-card bb-motion-rise" elevation="3" rounded="xl" dir="rtl" tabindex="-1">
      <header class="point-route__header">
        <v-text-field v-if="showSearch" class="point-route__search point-route__search--mobile" :model-value="searchTerm"
          placeholder="جست‌وجوی نام مکان یا خیابان" aria-label="جست‌وجوی مقصد یا مکان"
          prepend-inner-icon="mdi-magnify" density="compact" variant="outlined" rounded="lg"
          hide-details clearable autocomplete="off" maxlength="200"
          @update:model-value="emit('search-update', String($event ?? ''))"
          @focus="emit('search-focus')" @keydown.enter.prevent="emit('search-submit')" />
      </header>

      <div class="point-route__content">
        <div class="point-route__endpoints" aria-label="مبدأ و مقصد مسیر">
          <div class="point-route__endpoint">
            <span class="point-route__endpoint-name">{{ api.manualOrigin.value ? 'مبدأ دستی' : api.provisionalRoute.value ? 'مبدأ تقریبی' : 'مبدأ' }}</span>
            <bdi class="point-route__endpoint-address" dir="auto" :title="originAddress">{{ originAddress }}</bdi>
            <v-btn
              id="map-origin-picker-open"
              icon="mdi-pencil-outline"
              size="x-small"
              variant="text"
              color="primary"
              :disabled="!canChooseOrigin"
              aria-label="تغییر مبدأ"
              title="تغییر مبدأ"
              @click="emit('choose-origin')"
            />
          </div>
          <div class="point-route__endpoint">
            <span class="point-route__endpoint-name">مقصد</span>
            <bdi class="point-route__endpoint-address" dir="auto" :title="destinationAddress">{{ destinationAddress }}</bdi>
            <v-btn
              id="map-destination-picker-open"
              icon="mdi-pencil-outline"
              size="x-small"
              variant="text"
              color="primary"
              aria-label="تغییر مقصد"
              title="تغییر مقصد"
              @click="emit('choose-destination')"
            />
          </div>
        </div>
        <div v-if="api.manualOrigin.value && step === 'plan'" class="point-route__origin-note" role="note">
          <v-icon icon="mdi-information-outline" size="19" aria-hidden="true" />
          <p><strong>مسیر پیش‌نمایش</strong> از مبدأ دستی شماست. شروع راهبری، مسیری تازه از GPS دستگاه محاسبه می‌کند.</p>
        </div>

        <template v-if="step === 'point'">
          <p v-if="shareFeedback" role="status" class="point-route__message">{{ shareFeedback }}</p>
          <label v-if="shareFallback" class="point-route__fallback">پیوند را برای ارسال انتخاب و کپی کنید.
            <textarea :value="shareFallback" readonly dir="ltr" @focus="selectShareFallback" />
          </label>
          <div class="point-route__actions point-route__actions--initial">
            <v-btn id="point-route-remove-button" class="point-route__remove" icon="mdi-close" color="error" variant="tonal"
              aria-label="لغو سفر و حذف مقصد" title="لغو سفر" @click="requestDelete" />
            <v-menu v-model="shareMenuOpen" location="top" :close-on-content-click="true">
              <template #activator="{ props: menuProps }">
                <v-btn v-bind="menuProps" class="point-route__send" icon="mdi-share-variant" variant="tonal" color="primary"
                  :disabled="sharePending" aria-label="اشتراک‌گذاری سفر" title="اشتراک‌گذاری سفر" />
              </template>
              <v-list density="compact" dir="rtl" aria-label="گزینه‌های اشتراک‌گذاری سفر">
                <v-list-item prepend-icon="mdi-map-marker-outline" title="اشتراک‌گذاری مبدأ" :disabled="!startSharePayload"
                  @click="sendStartPoint" />
                <v-list-item prepend-icon="mdi-map-marker" title="اشتراک‌گذاری مقصد" :disabled="!destinationSharePayload"
                  @click="sendPoint" />
                <v-list-item prepend-icon="mdi-map-marker-path" title="اشتراک‌گذاری مسیر سفر" :disabled="!travelSharePayload"
                  @click="sendTravel" />
              </v-list>
            </v-menu>
            <v-btn class="point-route__bookmark" :icon="tripBookmarked ? 'mdi-bookmark-outline' : 'mdi-bookmark-plus-outline'"
              variant="tonal" color="primary" :disabled="!canBookmarkTrip || tripBookmarked"
              :aria-label="tripBookmarked ? 'این سفر در فهرست ذخیره‌شده‌هاست' : 'ذخیرهٔ این سفر در نشانک‌ها'"
              :title="tripBookmarked ? 'این سفر ذخیره شده است' : 'ذخیرهٔ این سفر'"
              :aria-pressed="tripBookmarked" @click="emit('bookmark-trip')" />
            <v-btn class="point-route__travel" color="primary" variant="flat" rounded="lg" prepend-icon="mdi-navigation-variant" @click="showPlan">سفر</v-btn>
          </div>
        </template>

        <template v-else>
          <div class="point-route__choices" role="group" aria-label="تنظیمات سفر">
            <button type="button" class="point-route__choice" aria-controls="map-point-transport-choices-sheet"
              :aria-label="`انتخاب وسیلهٔ دیگر؛ وسیلهٔ فعلی: ${modeLabel}`" title="انتخاب وسیلهٔ دیگر"
              @click="emit('choose-transport')">
              <v-icon icon="mdi-car-multiple" aria-hidden="true" />
              <span><strong>وسیلهٔ حرکت</strong><small>وسیلهٔ فعلی: {{ modeLabel }}</small></span>
              <v-icon icon="mdi-chevron-left" aria-hidden="true" />
            </button>
            <button type="button" class="point-route__choice" :disabled="!api.routes.value.length"
              :aria-label="`انتخاب مسیر دیگر؛ مسیر ${formatFaNumber(api.index.value + 1)} از ${formatFaNumber(api.routes.value.length)}`"
              title="انتخاب مسیر دیگر" @click="emit('choose-route')">
              <v-icon icon="mdi-routes" aria-hidden="true" />
              <span><strong>مسیرها</strong><small>مسیر {{ formatFaNumber(api.index.value + 1) }} از {{ formatFaNumber(api.routes.value.length) }}</small></span>
              <v-icon icon="mdi-chevron-left" aria-hidden="true" />
            </button>
          </div>
          <p v-if="api.loading.value" class="point-route__message" role="status">در حال محاسبهٔ مسیرهای {{ modeLabel }}…</p>
          <p v-else-if="api.error.value" class="point-route__message point-route__error" role="alert">{{ api.error.value }}</p>
          <div class="point-route__metrics" aria-label="برآورد سفر">
            <div><span>مسافت</span><strong>{{ api.distanceLabel.value }}</strong></div>
            <div><span>زمان تقریبی سفر</span><strong>{{ api.durationLabel.value }}</strong></div>
          </div>
          <div class="point-route__actions point-route__actions--plan">
            <v-btn class="point-route__start" color="primary" variant="flat" rounded="lg" prepend-icon="mdi-navigation-variant"
              :disabled="!api.point.value" @click="emit('start')">{{ !ownPosition ? 'شروع و انتظار برای GPS' : api.manualOrigin.value ? 'شروع راهبری از GPS' : 'شروع سفر' }}</v-btn>
            <v-btn variant="text" color="primary" rounded="lg" @click="backToPoint" class="point-route__cancel">انصراف</v-btn>
            <v-btn id="point-route-remove-button" class="point-route__remove" icon="mdi-close" color="error" variant="tonal"
              aria-label="لغو سفر و حذف مقصد" title="لغو سفر" @click="requestDelete" />
            <v-btn v-if="api.error.value || (!api.routes.value.length && !api.loading.value)"
              class="point-route__retry" icon="mdi-refresh" variant="tonal" color="primary" rounded="lg"
              aria-label="محاسبهٔ دوبارهٔ مسیر" title="محاسبهٔ دوبارهٔ مسیر" :disabled="api.loading.value"
              @click="api.findRoutes()" />
          </div>
        </template>
      </div>
    </v-card>
  </section>
  </Transition>
  <!-- Destructive removal still needs explicit confirmation. -->
  <v-dialog v-model="confirmDeleteOpen" max-width="24rem" :close-on-back="false"
    aria-labelledby="point-route-delete-title" aria-describedby="point-route-delete-description"
    @after-enter="focusCancelRemoval">
    <v-card class="point-route__delete-confirm" rounded="xl" dir="rtl">
      <v-card-title id="point-route-delete-title">مقصد و مسیر حذف شود؟</v-card-title>
      <v-card-text id="point-route-delete-description">
        مقصد <strong><bdi dir="auto">{{ api.title.value }}</bdi></strong> و مسیرهای محاسبه‌شده حذف می‌شوند؛
        راهبری جاری متوقف می‌شود.
      </v-card-text>
      <v-card-actions>
        <v-btn id="point-route-cancel-remove" variant="tonal" color="primary" rounded="lg" @click="confirmDeleteOpen = false">انصراف</v-btn>
        <v-btn color="error" variant="flat" rounded="lg" @click="confirmDelete">حذف مقصد و مسیر</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { formatFaNumber } from "@/datetime/format-fa-number";
import { useShare } from "@vueuse/core";
import { useMotion } from "@/composables/useMotion";
import type { useReversePlace } from "@/composables/use-reverse-place";
import type { usePointRoute } from "@/composables/use-point-route";
import type { OwnMapFix } from "@/composables/use-own-map-position";
import { createShareAttemptFence, originPointShare, selectedPointShare, travelShare, type PointSharePayload } from "@/map/selected-point-share";
import { transportLabel } from "@/map/transport-options";
const sheetTransitionName = useMotion().transitionName("bb-motion-rise");
const props = defineProps<{
  api: ReturnType<typeof usePointRoute>;
  reverse: ReturnType<typeof useReversePlace>;
  originReverse: ReturnType<typeof useReversePlace>;
  ownPosition: OwnMapFix | null;
  choicesOpen: boolean;
  pickingOrigin?: boolean;
  canChooseOrigin?: boolean;
  tripBookmarked?: boolean;
  canBookmarkTrip?: boolean;
  showSearch: boolean;
  searchTerm: string;
}>();
const emit = defineEmits<{ start: []; dismiss: []; 'search-focus': []; 'search-update': [value: string]; 'search-submit': []; 'choose-route': []; 'choose-transport': []; 'choose-origin': []; 'choose-destination': []; 'use-gps-origin': []; 'bookmark-trip': []; 'layout-change': [] }>();
const confirmDeleteOpen = defineModel<boolean>("confirmDeleteOpen", { default: false });
const step = ref<"point" | "plan">("point");
const shareFeedback = ref("");
const shareFallback = ref("");
const sharePending = ref(false);
const shareMenuOpen = ref(false);
const startPoint = computed(() => props.api.manualOrigin.value ?? props.api.plannedFrom.value ??
  (props.ownPosition ? { lat: props.ownPosition.lat, lon: props.ownPosition.lon } : null));
const startSharePayload = computed(() => originPointShare(startPoint.value));
const destinationSharePayload = computed(() => selectedPointShare(props.api.point.value));
const travelSharePayload = computed(() => travelShare(startPoint.value, props.api.point.value));
const shareFence = createShareAttemptFence();
const { isSupported, share } = useShare();
function resetShare(): void {
  shareFence.reset();
  shareMenuOpen.value = false;
  sharePending.value = false;
  shareFeedback.value = "";
  shareFallback.value = "";
}
watch(() => props.api.point.value, () => {
  resetShare(); step.value = "point";
  confirmDeleteOpen.value = false;
}, { flush: "sync" });
watch(() => [props.api.manualOrigin.value, props.api.plannedFrom.value], resetShare, { flush: "sync" });
watch(() => props.api.sheetOpen.value, (open) => {
  if (!open) { resetShare(); confirmDeleteOpen.value = false; }
}, { flush: "sync" });
watch(() => props.choicesOpen, (open) => { if (open) resetShare(); }, { flush: "sync" });
watch(confirmDeleteOpen, (open, previous) => {
  if (!open && previous && props.api.point.value && props.api.sheetOpen.value)
    void nextTick(() => document.getElementById("point-route-remove-button")?.focus());
});
watch(step, async () => { await nextTick(); emit("layout-change"); });
function showPlan(): void {
  resetShare();
  step.value = "plan";
  props.api.routesVisible.value = true;
}
function backToPoint(): void {
  step.value = "point";
  props.api.routesVisible.value = false;
  void nextTick(() => document.getElementById("map-point-route-sheet")?.focus());
}
function returnToPoint(): boolean {
  if (step.value !== "plan") return false;
  backToPoint(); return true;
}
defineExpose({ returnToPoint });
function selectShareFallback(event: FocusEvent): void {
  if (event.target instanceof HTMLTextAreaElement) event.target.select();
}
async function sendPoint(): Promise<void> {
  const point = props.api.point.value;
  await sendShare(selectedPointShare(point));
}
async function sendStartPoint(): Promise<void> { await sendShare(startSharePayload.value); }
async function sendTravel(): Promise<void> { await sendShare(travelSharePayload.value); }
async function sendShare(payload: PointSharePayload | null): Promise<void> {
  const point = props.api.point.value;
  if (!point || !payload) return;
  const attempt = shareFence.begin();
  if (attempt === null) return;
  shareMenuOpen.value = false;
  sharePending.value = true;
  shareFeedback.value = ""; shareFallback.value = "";
  try {
    if (isSupported.value) {
      try { await share(payload); return; } // Called directly from the action click, before any other await.
      catch (error) { if ((error as { name?: string })?.name === "AbortError") return; }
    }
    if (!shareFence.isCurrent(attempt) || props.api.point.value !== point) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("NO_CLIPBOARD");
      await navigator.clipboard.writeText(payload.url);
      if (shareFence.isCurrent(attempt) && props.api.point.value === point)
        shareFeedback.value = "پیوند انتخاب‌شده کپی شد؛ آن را برای مخاطب بفرستید.";
    } catch {
      if (!shareFence.isCurrent(attempt) || props.api.point.value !== point) return;
      shareFallback.value = payload.url;
      shareFeedback.value = "اشتراک‌گذاری خودکار در این مرورگر ممکن نیست.";
      await nextTick();
      if (shareFence.isCurrent(attempt) && props.api.point.value === point)
        document.querySelector<HTMLTextAreaElement>(".point-route__fallback textarea")?.focus();
    }
  } finally {
    shareFence.finish(attempt);
    sharePending.value = shareFence.busy;
  }
}
function requestDelete(): void { confirmDeleteOpen.value = true; }
function focusCancelRemoval(): void { document.getElementById("point-route-cancel-remove")?.focus(); }
function confirmDelete(): void {
  if (!confirmDeleteOpen.value || !props.api.point.value) return;
  confirmDeleteOpen.value = false; props.api.clear(); emit("dismiss");
}
function onEscape(): void {
  if (confirmDeleteOpen.value) confirmDeleteOpen.value = false;
  else if (step.value === "plan") backToPoint();
  else { props.api.sheetOpen.value = false; emit("dismiss"); }
}
const modeLabel = computed(() => transportLabel(props.api.profile.value));
// Never substitute a snapped route vertex for the origin. Before routing,
// the live fix is approximate and we show coordinates rather than invent an address.
const originAddress = computed(() => {
  const from = props.api.manualOrigin.value ?? props.api.plannedFrom.value ?? props.ownPosition;
  if (!from) return "در انتظار موقعیت مبدأ";
  if ((props.api.manualOrigin.value || props.api.plannedFrom.value) && props.originReverse.address.value?.formattedAddress)
    return props.originReverse.address.value.formattedAddress;
  if ((props.api.manualOrigin.value || props.api.plannedFrom.value) && props.originReverse.loading.value) return "در حال یافتن نشانی مبدأ…";
  return `${from.lat.toFixed(5)}, ${from.lon.toFixed(5)} (نشانی در دسترس نیست)`;
});
const destinationAddress = computed(() => {
  if (props.api.address.value) return props.api.address.value;
  if (props.reverse.loading.value) return "در حال یافتن نشانی مقصد…";
  const to = props.api.point.value;
  return to ? `${to.lat.toFixed(5)}, ${to.lon.toFixed(5)} (نشانی در دسترس نیست)` : "مقصد انتخاب نشده است";
});
</script>

<style scoped>
section.point-route-shell { position: fixed; z-index: 7; pointer-events: none;
  right: calc(5.5rem + env(safe-area-inset-right, 0px)); bottom: calc(1rem + env(safe-area-inset-bottom, 0px));
  width: min(36rem, calc(100vw - 34rem)); max-width: 100%; }
.point-route { pointer-events: auto; display: flex; flex-direction: column; max-height: min(70dvh, 36rem); overflow: hidden; }
.point-route__header { display: none; flex: 0 0 auto; align-items: center; gap: .35rem;
  min-height: 54px; padding: .65rem .85rem; border-bottom: 1px solid rgba(var(--v-theme-on-surface), .12); }
.point-route__search--mobile { display: none; flex: 1 1 auto; min-width: 0; }
.point-route__search--mobile :deep(.v-input) { width: 100%; min-width: 0; }
.point-route__search :deep(.v-field) { min-height: 44px; }
.point-route__search :deep(.v-field__input) { min-height: 44px; padding-block: .45rem; }
.point-route__search :deep(.v-field__prepend-inner),
.point-route__search :deep(.v-field__append-inner) { align-items: center; }
.point-route__content { overflow-y: auto; overscroll-behavior: contain; min-height: 0; }
.point-route__endpoints { display: grid; gap: .3rem; padding: .7rem .85rem;
  border-bottom: 1px solid rgba(var(--v-theme-on-surface), .1); }
/* A connected A-to-B rail reads as a trip, not two unrelated address form fields. */
.point-route__endpoint { position: relative; display: grid; grid-template-columns: 12px 4.25rem minmax(0, 1fr) auto; align-items: center;
  column-gap: .35rem; row-gap: .55rem; min-width: 0; min-height: 34px; }
.point-route__endpoint::before { content: ''; width: 11px; height: 11px; border: 2px solid rgb(var(--v-theme-primary));
  border-radius: 50%; background: rgb(var(--v-theme-surface)); }
.point-route__endpoint:last-child::before { border-color: rgb(var(--v-theme-error)); background: rgb(var(--v-theme-error)); }
.point-route__endpoint:first-child::after { content: ''; position: absolute; right: 4px;
  top: calc(50% + 8px); height: calc(100% + .3rem - 16px);
  border-inline-start: 2px dashed rgba(var(--v-theme-on-surface), .3); }
.point-route__endpoint-name { font-weight: 800; font-size: .82rem; }
/* Full origin/destination details remain readable on narrow phones; the
   containing trip card scrolls when either address grows beyond the viewport. */
.point-route__endpoint-address { display: block; justify-self: end; width: max-content; max-width: 100%;
  min-width: 0; white-space: normal; overflow-wrap: anywhere; text-align: start; font-size: .82rem; line-height: 1.5; }
.point-route__origin-actions { display: flex; flex-wrap: wrap; gap: .35rem; padding: .4rem .85rem; }
.point-route__origin-actions button { display: inline-flex; align-items: center; justify-content: center; gap: .3rem;
  min-height: 44px; padding: .4rem .7rem; border: 1px solid rgba(var(--v-theme-primary), .4);
  border-radius: 12px; background: rgba(var(--v-theme-primary), .08); color: rgb(var(--v-theme-primary));
  font: 700 .85rem/1.4 var(--bb-font-family, sans-serif); cursor: pointer; }
.point-route__origin-actions button:disabled { opacity: .5; cursor: not-allowed; }
.point-route__origin-note { display: flex; align-items: flex-start; gap: .45rem; margin: .15rem .85rem .5rem;
  padding: .55rem .7rem; border: 1px solid rgba(var(--v-theme-primary), .24); border-radius: 12px;
  background: rgba(var(--v-theme-primary), .07); font-size: .82rem; line-height: 1.5; }
.point-route__origin-note .v-icon { flex: none; color: rgb(var(--v-theme-primary)); }
.point-route__origin-note p { margin: 0; }
.point-route__choices { display: grid; gap: .45rem; padding: .65rem .85rem; }
.point-route__choice { display: flex; align-items: center; gap: .55rem; width: 100%; min-height: 56px; padding: .5rem .7rem;
  border: 1px solid rgba(var(--v-theme-on-surface), .12); border-radius: var(--bb-radius-nested, 16px);
  background: rgba(var(--v-theme-primary), .035);
  text-align: start; color: inherit; cursor: pointer; font: inherit; transition: background-color .15s, border-color .15s; }
.point-route__choice:hover:not(:disabled) { border-color: rgba(var(--v-theme-primary), .48);
  background: rgba(var(--v-theme-primary), .09); }
.point-route__choice:disabled { opacity: .55; cursor: not-allowed; }
.point-route__choice > .v-icon:first-child { flex: 0 0 38px; width: 38px; height: 38px;
  border-radius: 12px; color: rgb(var(--v-theme-primary)); background: rgba(var(--v-theme-primary), .12); }
.point-route__choice > .v-icon:last-child { color: rgb(var(--v-theme-primary)); }
.point-route__choice > span { flex: 1; min-width: 0; display: grid; }
.point-route__choice strong { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .9rem; }
.point-route__choice small { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: .8rem; opacity: .8; }
.point-route__metrics { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: .4rem; padding: .25rem .85rem .7rem; }
.point-route__metrics > div { display: grid; gap: .1rem; min-width: 0; padding: .55rem .7rem;
  border: 1px solid rgba(var(--v-theme-on-surface), .1); border-radius: var(--bb-radius-nested, 16px);
  background: rgba(var(--v-theme-on-surface), .04); }
.point-route__metrics span { font-size: .81rem; opacity: .8; }
.point-route__metrics strong { font-size: 1.08rem; font-weight: 850; font-variant-numeric: tabular-nums; }
.point-route__message { margin: .4rem .85rem; font-size: .84rem; line-height: 1.5; }
.point-route__error { color: rgb(var(--v-theme-error)); }
.point-route__fallback { display: grid; gap: .3rem; margin: .4rem .85rem; font-size: .85rem; }
.point-route__fallback textarea { width: 100%; min-height: 3rem; padding: .35rem; border: 1px solid currentColor; border-radius: .5rem; resize: none; }
.point-route__actions { position: sticky; bottom: 0; z-index: 1; display: flex; flex-wrap: wrap; gap: .5rem;
  padding: .65rem .85rem calc(.65rem + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid rgba(var(--v-theme-on-surface), .12); background: rgb(var(--v-theme-surface)); }
.point-route__actions :deep(.v-btn) { flex: 1 1 8rem; min-height: 46px; height: auto;
  font-weight: 800; }
.point-route__actions--plan :deep(.v-btn) { padding-inline: .5rem; }
.point-route__actions--plan :deep(.point-route__start) { flex: 1 0 auto; }
.point-route__actions--plan :deep(.point-route__cancel) { flex: 0 0 auto; }
.point-route__actions--initial :deep(.point-route__send),
.point-route__actions--initial :deep(.point-route__bookmark),
.point-route__actions--initial :deep(.point-route__remove),
.point-route__actions--plan :deep(.point-route__retry),
.point-route__actions--plan :deep(.point-route__remove) { flex: 0 0 46px; min-width: 46px; padding-inline: 0; }
.point-route__actions--initial :deep(.point-route__travel) { flex: 1 1 8rem; }
/* Prefer moving a complete touch target to another row over splitting its label. */
.point-route__actions :deep(.v-btn__content) { white-space: nowrap; text-align: center; }
.point-route__header :deep(.v-btn:focus-visible), .point-route button:focus-visible, .point-route textarea:focus-visible {
  outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
.point-route__delete-confirm { max-height: min(85dvh, 24rem); overflow: hidden; }
.point-route__delete-confirm :deep(.v-card-title) { white-space: normal; overflow-wrap: anywhere; }
.point-route__delete-confirm :deep(.v-card-text) { overflow-y: auto; overflow-wrap: anywhere; line-height: 1.65; }
.point-route__delete-confirm :deep(.v-card-actions) { flex-wrap: wrap; gap: .4rem; padding: .5rem .75rem calc(.75rem + env(safe-area-inset-bottom, 0px)); }
.point-route__delete-confirm :deep(.v-card-actions .v-btn) { min-height: 44px; }
@media (max-width: 1023px) {
  section.point-route-shell { left: calc(.75rem + env(safe-area-inset-left, 0px)); right: auto;
    width: min(30rem, calc(100vw - 7.5rem)); }
}
@media (max-width: 599px) {
  section.point-route-shell { left: 0; right: 0; bottom: 0; width: auto; }
  .point-route__header { display: flex; }
  .point-route__search--mobile { display: block; }
  /* Match active guidance: the dock reaches the bottom edge, while two 48px
     action rows and the workspace tabs remain above its measured top. */
  .point-route.bb-map-navigation-card { border-radius: var(--bb-radius-card, 24px) var(--bb-radius-card, 24px) 0 0 !important;
    max-height: min(52dvh, 27rem, max(7rem, calc(100dvh - 12.25rem - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)))); }
  .point-route-shell--expanded .point-route.bb-map-navigation-card {
    max-height: min(40rem, max(7rem, calc(100dvh - 12.25rem - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))));
  }
  .point-route__header, .point-route__endpoints, .point-route__choices, .point-route__metrics, .point-route__actions {
    padding-inline: .85rem; }
}
@media (max-height: 430px) and (max-width: 599px) {
  .point-route.bb-map-navigation-card {
    max-height: max(7rem, calc(100dvh - 12.25rem - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)));
    overflow-y: auto; /* One scroll surface when the header and footer alone fill the card. */
  }
  .point-route__content { flex: none; overflow: visible; }
}

/* The route actions and metrics must read as separate controls on a dark card. */
:global(:root.dark .point-route__choice),
:global(:root.dark .point-route__metrics > div) {
  background: var(--bb-color-inset);
  border-color: var(--bb-color-outline);
}
:global(:root.dark .point-route__choice:hover:not(:disabled)) {
  background: rgba(var(--v-theme-primary), .16);
  border-color: rgb(var(--v-theme-primary));
}
</style>
