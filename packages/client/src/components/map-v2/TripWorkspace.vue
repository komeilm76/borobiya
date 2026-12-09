<template>
  <Transition :name="transition">
    <section v-if="trip.picking.value" class="v2-trip-surface v2-trip-picker" aria-labelledby="v2-picker-title" dir="rtl">
      <header class="v2-trip-heading">
        <span class="v2-trip-step" aria-hidden="true">{{ trip.pickingOrigin.value ? '۱' : '۲' }}</span>
        <div><small>برنامهٔ سفر · {{ trip.pickingOrigin.value ? 'گام اول' : 'گام دوم' }}</small>
          <h1 id="v2-picker-title">{{ trip.pickingOrigin.value ? 'از کجا حرکت می‌کنید؟' : 'کجا می‌خواهید بروید؟' }}</h1></div>
        <v-btn v-if="trip.editingOrigin.value" icon="mdi-close" variant="text" aria-label="لغو تغییر مبدأ" @click="trip.editingOrigin.value = false" />
        <v-btn v-else-if="trip.step.value === 'destination'" icon="mdi-arrow-right" variant="text" aria-label="بازگشت به انتخاب مبدأ"
          @click="trip.step.value = 'origin'; trip.origin.value = null" />
      </header>
      <button class="v2-trip-search" type="button" @click="trip.searchOpen.value = true">
        <v-icon icon="mdi-magnify" aria-hidden="true" /><span>جست‌وجوی مکان یا آدرس</span><v-icon icon="mdi-chevron-left" size="18" aria-hidden="true" />
      </button>
      <p v-if="!canPlan" class="v2-trip-note" role="status">{{ lockedReason }}
        <v-btn variant="text" color="primary" size="small" @click="$emit('verify')">بررسی دوباره</v-btn>
      </p>
      <template v-else>
        <div class="v2-trip-pick-options">
          <button type="button" :aria-pressed="!trip.direct.value" @click="trip.direct.value = false"><v-icon icon="mdi-map-marker-outline" size="18" />پین وسط</button>
          <button type="button" :aria-pressed="trip.direct.value" @click="trip.direct.value = true"><v-icon icon="mdi-gesture-tap" size="18" />لمس نقشه</button>
          <v-btn v-if="trip.pickingOrigin.value" variant="text" color="primary" prepend-icon="mdi-crosshairs-gps" @click="trip.useGpsOrigin">موقعیت من</v-btn>
        </div>
        <p class="v2-trip-note">{{ trip.direct.value ? 'نقطهٔ دلخواه را لمس کنید یا انگشت را روی آن نگه دارید.' : 'نقشه را حرکت دهید؛ نقطهٔ زیر پین را تأیید کنید.' }}</p>
        <p v-if="trip.error.value" role="alert" class="v2-trip-error">{{ trip.error.value }}</p>
        <v-btn v-if="!trip.direct.value" id="v2-confirm-point" block color="primary" variant="flat" rounded="lg"
          :disabled="!trip.center.value || trip.moving.value" @click="trip.confirmCenter">{{ trip.pickingOrigin.value ? 'تأیید مبدأ' : 'تأیید مقصد' }}</v-btn>
        <details class="v2-saved-places">
          <summary><v-icon icon="mdi-bookmark-outline" size="18" />مکان‌های ذخیره‌شده <span>{{ trip.saved.places.value.length.toLocaleString('fa-IR') }}</span></summary>
          <ul v-if="trip.saved.places.value.length" aria-label="مکان‌های ذخیره‌شده">
            <li v-for="place in trip.saved.places.value" :key="place.id">
              <button type="button" @click="trip.chooseSaved(place)">{{ place.label }}</button>
              <v-btn icon="mdi-pencil-outline" variant="text" size="small" :aria-label="`تغییر نام ${place.label}`" data-place-action="rename" :data-place-id="place.id" @click="places.open('rename', place.id)" />
              <v-btn icon="mdi-delete-outline" variant="text" size="small" :aria-label="`حذف ${place.label}`" data-place-action="remove" :data-place-id="place.id" @click="places.open('remove', place.id)" />
            </li>
          </ul>
          <v-btn variant="text" color="primary" prepend-icon="mdi-bookmark-plus-outline" :disabled="!trip.center.value" data-place-action="create" @click="openCreatePlace">ذخیرهٔ نقطهٔ زیر پین</v-btn>
          <p v-if="trip.saved.error.value" role="alert" class="v2-trip-error">{{ trip.saved.error.value }}</p>
        </details>
      </template>
    </section>
  </Transition>

  <Transition :name="transition">
    <section v-if="api.navigating.value" ref="guidanceElement" tabindex="-1" class="v2-trip-surface v2-trip-guidance" aria-label="راهبری سفر" dir="rtl">
      <header class="v2-trip-heading"><v-icon icon="mdi-navigation-variant" color="primary" size="28" />
        <div><small>{{ api.navigationPending.value ? 'در انتظار موقعیت دقیق' : 'راهبری سفر' }}</small><h2>{{ api.title.value }}</h2></div></header>
      <span class="sr-only" role="status" aria-live="polite">{{ telemetry.announcement.value }}</span>
      <div class="v2-trip-metrics"><div><small>فاصلهٔ مستقیم تا مقصد</small><strong>{{ remaining }}</strong></div><div><small>زمان باقی‌مانده · بدون ترافیک</small><strong>{{ telemetry.remainingTime.value }}</strong></div></div>
      <p class="v2-trip-note">سرعت GPS: {{ telemetry.speed.value === null ? '—' : telemetry.speed.value.toLocaleString('fa-IR') }} کیلومتر/ساعت · حد مجاز: دادهٔ معتبر موجود نیست</p>
      <p v-if="telemetry.gpsMessage.value" role="status" class="v2-trip-note">{{ telemetry.gpsMessage.value }}</p>
      <v-btn v-if="trip.own.error.value && !trip.own.active.value" block variant="tonal" color="primary" @click="retryGps">تلاش دوباره برای GPS</v-btn>
      <p v-if="api.rerouteMessage.value" role="alert" class="v2-trip-note">{{ api.rerouteMessage.value }}</p>
      <v-btn v-if="!trip.follow.value" block color="primary" variant="tonal" prepend-icon="mdi-crosshairs-gps" @click="trip.resume">دنبال‌کردن موقعیت من</v-btn>
      <div class="v2-trip-actions"><v-btn variant="tonal" color="primary" @click="trip.edit">ویرایش سفر</v-btn><v-btn variant="text" color="error" @click="endOpen = true">پایان سفر</v-btn></div>
    </section>
  </Transition>

  <div class="v2-route-host" v-show="!trip.picking.value">
    <PointRouteSheet managed-back :api="api" :reverse="trip.reverse" :origin-reverse="trip.originReverse" :own-position="trip.own.position.value"
      :can-choose-origin="canPlan" :choices-open="choicesOpen || transportOpen" :picking-origin="trip.editingOrigin.value" :show-search="false"
      v-model:confirm-delete-open="deleteOpen" @start="trip.start" @choose-origin="trip.editingOrigin.value = true"
      @use-gps-origin="trip.useGpsOrigin" @choose-route="choices.open('routes')" @choose-transport="choices.open('transport')" @layout-change="trip.fit" />
    <PointRouteChoicesSheet :api="api" :open="choicesOpen" :show-search="false" @choose="choices.preview" @confirm="choices.accept" @close="choices.dismiss" @after-enter="choices.afterEnter('routes')" @after-leave="restoreChoiceFocus('routes')" />
    <PointTransportChoicesSheet :api="api" :open="transportOpen" :show-search="false" @confirm="choices.confirmTransport" @close="choices.dismiss" @after-enter="choices.afterEnter('transport')" @after-leave="restoreChoiceFocus('transport')" />
  </div>

  <v-dialog :close-on-back="false" data-v2-back="trip" data-v2-surface="save" :model-value="places.saveOpen.value" @update:model-value="open => { if (!open) places.dismiss('save'); }" @after-leave="restorePlaceFocus('save')" max-width="26rem" aria-labelledby="v2-save-title">
    <v-card rounded="xl" dir="rtl"><v-card-title id="v2-save-title">{{ places.action.value === 'rename' ? 'تغییر نام مکان' : 'ذخیرهٔ مکان' }}</v-card-title>
      <v-card-text><v-text-field v-model="places.label.value" label="نام مکان" maxlength="40" counter autofocus @keydown.enter.prevent="places.confirm" />
        <p v-if="trip.saved.error.value" role="alert">{{ trip.saved.error.value }}</p></v-card-text>
      <v-card-actions><v-btn variant="text" @click="places.dismiss('save')">انصراف</v-btn><v-btn color="primary" variant="flat" :disabled="!places.label.value.trim()" @click="places.confirm">ذخیره</v-btn></v-card-actions></v-card>
  </v-dialog>
  <v-dialog :close-on-back="false" data-v2-back="trip" data-v2-surface="remove" :model-value="places.removeOpen.value" max-width="26rem" aria-label="حذف مکان ذخیره‌شده" @update:model-value="open => { if (!open) places.dismiss('remove'); }" @after-leave="restorePlaceFocus('remove')">
    <v-card rounded="xl" dir="rtl"><v-card-title>مکان حذف شود؟</v-card-title><v-card-text>{{ places.current.value?.label }}<p v-if="trip.saved.error.value" role="alert">{{ trip.saved.error.value }}</p></v-card-text><v-card-actions>
      <v-btn @click="places.dismiss('remove')">انصراف</v-btn><v-btn color="error" @click="places.confirm">حذف مکان</v-btn></v-card-actions></v-card>
  </v-dialog>
  <v-dialog :close-on-back="false" data-v2-back="trip" data-v2-surface="end" v-model="endOpen" max-width="26rem" aria-label="پایان سفر">
    <v-card rounded="xl" dir="rtl"><v-card-title>سفر پایان یابد؟</v-card-title><v-card-text>راهبری متوقف و مقصد و مسیر پاک می‌شوند.</v-card-text><v-card-actions>
      <v-btn @click="endOpen = false">ادامهٔ سفر</v-btn><v-btn color="error" @click="trip.clear(); endOpen = false">پایان سفر</v-btn></v-card-actions></v-card>
  </v-dialog>
  <v-dialog :close-on-back="false" data-v2-back="trip" data-v2-surface="arrival" :model-value="trip.arrivalOpen.value" max-width="26rem" aria-label="رسیدن به مقصد" @update:model-value="trip.dismissArrival">
    <v-card rounded="xl" dir="rtl"><v-card-title>به مقصد رسیدید</v-card-title><v-card-text>پایان مسیر بر اساس GPS برآورد شده است؛ محیط واقعی را بررسی کنید.</v-card-text>
      <v-card-actions><v-btn color="primary" @click="trip.dismissArrival">متوجه شدم</v-btn></v-card-actions></v-card>
  </v-dialog>
</template>
<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, ref, watch } from "vue";
import { useMotion } from "@/composables/useMotion";
import { formatRouteDistance } from "@/sos/route-preview";
import { useTripChoices } from "@/map-v2/use-trip-choices";
import { useSavedPlaceDialogs } from "@/map-v2/use-saved-place-dialogs";
import { useTripTelemetry } from "@/map-v2/use-trip-telemetry";
import type { useTripWorkspace } from "@/map-v2/use-trip-workspace";
const PointRouteSheet = defineAsyncComponent(() => import("@/components/map/PointRouteSheet.vue"));
const PointRouteChoicesSheet = defineAsyncComponent(() => import("@/components/map/PointRouteChoicesSheet.vue"));
const PointTransportChoicesSheet = defineAsyncComponent(() => import("@/components/map/PointTransportChoicesSheet.vue"));
const props = defineProps<{ trip: ReturnType<typeof useTripWorkspace>; canPlan: boolean; lockedReason: string }>();
defineEmits<{ verify: [] }>();
const api = props.trip.journey;
const telemetry = useTripTelemetry(props.trip);
const guidanceElement = ref<HTMLElement | null>(null);
function retryGps(): void {
  props.trip.retryGps();
  // The retry action disappears once watching resumes; do not strand keyboard focus on body.
  void nextTick(() => {
    if (api.navigating.value && props.trip.own.active.value) guidanceElement.value?.focus({ preventScroll: true });
  });
}
const transition = useMotion().transitionName("v2-surface");
const remaining = computed(() => api.remaining.value === null ? '—' : formatRouteDistance(api.remaining.value));
const deleteOpen = ref(false), endOpen = ref(false);
const choices = useTripChoices({
  context: computed(() => props.trip.sessionKey.value && api.point.value
    ? JSON.stringify([props.trip.sessionKey.value, api.point.value.lat, api.point.value.lon]) : null),
  available: computed(() => props.canPlan && !props.trip.picking.value && !api.navigating.value),
  loading: api.loading, routes: api.routes, index: api.index, choose: api.choose, changeProfile: api.changeProfile,
  focus: panel => {
    if (document.querySelector(".v-overlay--active:not(.v-tooltip):not(.v-snackbar)")) return;
    document.getElementById(panel === "routes" ? "map-point-route-choices-sheet" : panel === "transport"
      ? "map-point-transport-choices-sheet" : "map-point-route-sheet")?.focus({ preventScroll: true });
  }
});
const choicesOpen = choices.routesOpen, transportOpen = choices.transportOpen;
function restoreChoiceFocus(panel: "routes" | "transport"): void {
  if (document.querySelector(".v-overlay--active:not(.v-tooltip):not(.v-snackbar)")) { choices.discardFocus(); return; }
  choices.afterLeave(panel);
}
const places = useSavedPlaceDialogs({
  context: computed(() => props.canPlan && props.trip.picking.value && props.trip.sessionKey.value
    ? JSON.stringify([props.trip.sessionKey.value, props.trip.pickingOrigin.value ? "origin" : "destination"]) : null),
  places: props.trip.saved.places, save: props.trip.saved.save, remove: props.trip.saved.remove,
  focus: target => {
    const root = document.querySelector<HTMLElement>(".v2-trip-picker .v2-saved-places");
    const button = Array.from(root?.querySelectorAll<HTMLButtonElement>("[data-place-action]") ?? [])
      .find(button => button.dataset.placeAction === target.action && (button.dataset.placeId ?? null) === target.id);
    if (button?.isConnected && !button.disabled) button.focus({ preventScroll: true });
    else root?.querySelector<HTMLElement>("summary")?.focus({ preventScroll: true });
  }
});
function openCreatePlace(): void { if (props.trip.center.value) places.open("create", props.trip.center.value); }
function restorePlaceFocus(surface: "save" | "remove"): void {
  if (document.querySelector(".v-overlay--active:not(.v-tooltip):not(.v-snackbar)")) { places.discardFocus(); return; }
  places.afterLeave(surface);
}
watch(props.trip.sessionKey, () => {
  deleteOpen.value = false; endOpen.value = false;
}, { flush: "sync" });
defineExpose({ dismiss: (surface?: string) => {
  // Arrival can appear above an already-open end-trip dialog; dismiss the actual
  // top surface, not a fixed priority that could change a hidden confirmation.
  if (surface) {
    switch (surface) {
      case "end": endOpen.value = false; return true;
      case "arrival": props.trip.dismissArrival(); return true;
      case "remove": return places.dismiss("remove");
      case "save": return places.dismiss("save");
      case "delete": deleteOpen.value = false; return true;
      default: return false;
    }
  }
  return choices.dismiss();
} });
</script>
<style scoped>
.v2-trip-picker, .v2-trip-guidance { padding: 16px; display: grid; gap: 12px; }
.v2-trip-heading { display: flex; align-items: center; gap: 10px; }
.v2-trip-heading > div { flex: 1; min-width: 0; }
.v2-trip-heading h1, .v2-trip-heading h2 { font-size: var(--bb-rescue-font-section); line-height: 1.6; margin: 0; overflow-wrap: anywhere; }
.v2-trip-heading small, .v2-trip-note, .v2-trip-metrics small { font-size: var(--bb-rescue-font-caption); color: var(--bb-color-muted); }
.v2-trip-step { display: grid; place-items: center; width: 36px; height: 36px; border-radius: var(--bb-radius-button); background: var(--bb-color-inset); color: var(--bb-color-primary); font-weight: 800; }
.v2-trip-search { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 10px 12px; border-radius: var(--bb-radius-button); border: 1px solid var(--bb-color-outline); color: var(--bb-color-muted); font-size: var(--bb-rescue-font-body); text-align: start; }
.v2-trip-search span { flex: 1; }
.v2-trip-pick-options { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; }
.v2-trip-pick-options > button { display: flex; align-items: center; justify-content: center; gap: 4px; min-height: 44px; padding-inline: 9px; border-radius: var(--bb-radius-button); font-size: var(--bb-rescue-font-caption); }
.v2-trip-pick-options > button[aria-pressed="true"] { background: var(--bb-color-inset); color: var(--bb-color-primary); box-shadow: inset 0 0 0 1px currentColor; }
.v2-trip-note { margin: 0; line-height: 1.8; }
.v2-trip-error { color: var(--bb-color-error); font-size: var(--bb-rescue-font-body); margin: 0; }
.v2-saved-places { border-top: 1px solid var(--bb-color-outline); padding-top: 4px; }
.v2-saved-places summary { cursor: pointer; min-height: 44px; display: flex; gap: 6px; align-items: center; color: var(--bb-color-muted); font-size: var(--bb-rescue-font-caption); }
.v2-saved-places summary span { margin-inline-start: auto; }
.v2-saved-places ul { list-style: none; padding: 0; }
.v2-saved-places li { display: flex; align-items: center; }
.v2-saved-places li > button:first-child { min-height: 44px; text-align: start; flex: 1; overflow-wrap: anywhere; }
.v2-trip-metrics { display: flex; gap: 24px; }
.v2-trip-metrics > div { display: grid; gap: 4px; }
.v2-trip-metrics strong { font-size: var(--bb-font-title); }
.v2-trip-actions { display: flex; gap: 8px; }
.v2-trip-picker button:focus-visible, .v2-saved-places summary:focus-visible { outline: 3px solid var(--bb-color-primary); outline-offset: 2px; }
/* Reuse the tested route forms, not their V1 positioning assumptions. */
.v2-route-host :deep(.point-route) { position: static; width: 100%; max-width: none; margin: 0; max-height: none; }
</style>
