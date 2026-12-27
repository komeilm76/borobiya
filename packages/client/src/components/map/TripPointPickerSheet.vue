<template>
  <section class="trip-picker" :class="{ 'trip-picker--expanded': expanded }"
    role="region" :aria-labelledby="titleId" dir="rtl" @keydown.esc.stop.prevent="handleEscape">
    <v-card class="trip-picker__card bb-floating-card bb-map-navigation-card" rounded="xl" elevation="3">
      <header class="trip-picker__header">
        <div class="trip-picker__title-wrap">
          <span class="trip-picker__step-icon" aria-hidden="true">
            <v-icon :icon="step === 'origin' ? 'mdi-map-marker-radius-outline' : 'mdi-map-marker-check-outline'" size="22" />
          </span>
          <div class="trip-picker__title-copy">
            <p class="trip-picker__eyebrow">{{ stepText }}</p>
            <h2 :id="titleId">{{ title }}</h2>
          </div>
        </div>
        <div class="trip-picker__header-actions">
          <v-btn class="trip-picker__mode" variant="tonal" color="primary" rounded="lg"
            :prepend-icon="pickMode === 'center' ? 'mdi-map-marker-outline' : 'mdi-gesture-tap'"
            :aria-label="pickMode === 'center' ? 'تغییر به انتخاب با لمس طولانی نقشه' : 'تغییر به انتخاب با پین ثابت'"
            @click="$emit('toggle-pick-mode')">
            {{ pickMode === 'center' ? 'پین ثابت' : 'لمس طولانی' }}
          </v-btn>
          <v-btn v-if="canClose" icon="mdi-close" variant="text" color="secondary" class="trip-picker__close"
            aria-label="بستن انتخاب مبدأ" title="بستن" @click="$emit('close')" />
        </div>
      </header>

      <div v-if="view === 'search'" class="trip-picker__subnav">
        <v-btn variant="text" color="primary" prepend-icon="mdi-arrow-right" rounded="lg" @click="returnToOverview">
          بازگشت به انتخاب {{ endpointName }}
        </v-btn>
      </div>
      <div v-else-if="view === 'all-trips'" class="trip-picker__subnav">
        <v-btn variant="text" color="primary" prepend-icon="mdi-arrow-right" rounded="lg" @click="returnToOverview">
          بازگشت به انتخاب {{ endpointName }}
        </v-btn>
        <strong>همهٔ سفرهای نشانک‌شده</strong>
      </div>

      <div v-if="view !== 'all-trips'" class="trip-picker__search" :class="{ 'trip-picker__search--results': view === 'search' }">
        <PlaceSearchPanel class="trip-picker__search-panel" :api="placeSearch" :ready="mapReady" :compact="true"
          :results-visible="view === 'search'" :distance-origin="distanceOrigin" :distance-caption="distanceCaption"
          :trip-action-label="`انتخاب به‌عنوان ${endpointName}`"
          @focus="openSearch" @select="$emit('focus-result', $event)"
          @select-for-trip="$emit('select-search-result', $event)" @show-all="$emit('show-search-results-on-map')" />
      </div>

      <div v-if="view === 'all-trips'" id="trip-picker-all-trips" class="trip-picker__all-trips" role="list"
        aria-label="همهٔ سفرهای نشانک‌شده" tabindex="-1">
        <SavedTripBookmarkCard v-for="trip in savedTrips" :key="trip.id" :trip="trip"
          @select="$emit('select-trip', $event)" @edit="beginEditTrip" @delete="beginDeleteTrip" />
        <p v-if="!savedTrips.length" class="trip-picker__empty">هنوز سفری نشانک نشده است.</p>
      </div>

      <div v-else-if="view === 'overview'" ref="overviewRef" class="trip-picker__overview" tabindex="-1">
        <p class="trip-picker__search-hint">نام مکان یا خیابان را جست‌وجو کنید؛ یا از مکان‌های ذخیره‌شده و سفرهای قبلی استفاده کنید.</p>
        <section v-if="savedPlaces.length || preview" class="trip-picker__section" aria-labelledby="saved-places-title">
          <div class="trip-picker__section-heading">
            <h3 id="saved-places-title">مکان‌های ذخیره‌شده</h3>
            <v-btn v-if="preview" size="small" variant="text" color="primary" rounded="lg"
              prepend-icon="mdi-bookmark-plus-outline" @click="beginSavePlace">ذخیرهٔ نقطه</v-btn>
            <span v-else>{{ savedPlaces.length }}</span>
          </div>
          <div class="trip-picker__places" role="list">
            <div v-for="place in savedPlaces" :key="place.id" class="trip-picker__place" role="listitem">
              <button type="button" class="trip-picker__place-select" :aria-label="`انتخاب ${place.label} به‌عنوان ${endpointName}`"
                @click="$emit('select-saved-place', place)">
                <span class="trip-picker__place-icon" :style="place.color ? { '--place-color': place.color } : undefined" aria-hidden="true">
                  <v-icon :icon="place.icon || 'mdi-map-marker-outline'" size="18" />
                </span>
                <span>{{ place.label }}</span>
              </button>
              <v-menu location="bottom end">
                <template #activator="{ props: menuProps }">
                  <v-btn v-bind="menuProps" icon="mdi-dots-vertical" size="small" variant="text"
                    :aria-label="`گزینه‌های مکان ${place.label}`" title="گزینه‌های مکان" @click.stop />
                </template>
                <v-list density="compact" dir="rtl">
                  <v-list-item prepend-icon="mdi-pencil-outline" title="ویرایش" @click="beginEditPlace(place)" />
                  <v-list-item prepend-icon="mdi-delete-outline" title="حذف" base-color="error" @click="placeToDelete = place" />
                </v-list>
              </v-menu>
            </div>
          </div>
        </section>
        <section v-if="savedTrips.length" class="trip-picker__section" aria-labelledby="saved-trips-title">
          <div class="trip-picker__section-heading">
            <h3 id="saved-trips-title">سفرهای نشانک‌شده</h3>
            <v-btn v-if="savedTrips.length > 2" size="small" variant="text" color="primary" rounded="lg"
              @click="showAllTrips">نمایش همه ({{ savedTrips.length }})</v-btn>
          </div>
          <div class="trip-picker__trip-list" role="list">
            <SavedTripBookmarkCard v-for="trip in savedTrips.slice(0, 2)" :key="trip.id" :trip="trip"
              @select="$emit('select-trip', $event)" @edit="beginEditTrip" @delete="beginDeleteTrip" />
          </div>
        </section>
        <p v-else class="trip-picker__empty">سفرهای نشانک‌شده پس از ذخیرهٔ مسیر اینجا نمایش داده می‌شوند.</p>
      </div>

      <footer v-if="view !== 'all-trips'" class="trip-picker__footer">
        <p v-if="error" class="trip-picker__error" role="alert">{{ error }}</p>
        <p v-if="view === 'overview'" class="trip-picker__map-hint">
          <v-icon :icon="pickMode === 'center' ? 'mdi-crosshairs-gps' : 'mdi-gesture-tap'" size="18" aria-hidden="true" />
          {{ mapInstruction }}
        </p>
        <div class="trip-picker__footer-actions">
          <v-btn v-if="step === 'origin'" class="trip-picker__gps" variant="tonal" color="primary" rounded="lg"
            prepend-icon="mdi-crosshairs-gps" :disabled="!mapReady" @click="$emit('use-gps-origin')">
            مبدأ من GPS
          </v-btn>
          <v-btn v-if="view === 'overview' && pickMode === 'center'" id="map-trip-picker-confirm"
            class="trip-picker__confirm" color="primary" variant="flat" rounded="lg"
            prepend-icon="mdi-check-circle-outline" :disabled="!preview || moving" @click="$emit('confirm-center')">
            {{ confirmLabel }}
          </v-btn>
        </div>
      </footer>
    </v-card>

    <v-dialog v-model="placeEditorOpen" max-width="28rem" dir="rtl" @after-enter="focusPlaceName">
      <v-card class="trip-picker__dialog" rounded="xl">
        <v-card-title>{{ placeBeingEdited ? 'ویرایش مکان ذخیره‌شده' : 'ذخیرهٔ نقطهٔ انتخاب‌شده' }}</v-card-title>
        <v-card-text>
          <v-text-field ref="placeNameField" v-model="placeDraft.label" label="نام مکان" placeholder="مثلاً خانه یا محل کار"
            variant="outlined" rounded="lg" maxlength="40" autofocus hide-details @keydown.enter.prevent="savePlace" />
          <div class="trip-picker__dialog-group">
            <span>نشان</span>
            <div class="trip-picker__icon-options">
              <v-btn v-for="icon in placeIcons" :key="icon" :icon="icon" size="small" rounded="lg"
                :variant="placeDraft.icon === icon ? 'flat' : 'tonal'" :color="placeDraft.icon === icon ? 'primary' : undefined"
                :aria-pressed="placeDraft.icon === icon" :aria-label="`نشان ${iconLabel(icon)}`" @click="placeDraft.icon = icon" />
            </div>
          </div>
          <div class="trip-picker__dialog-group">
            <span>رنگ</span>
            <div class="trip-picker__color-options">
              <button v-for="color in placeColors" :key="color" type="button" class="trip-picker__color"
                :style="{ backgroundColor: color }" :class="{ 'trip-picker__color--selected': placeDraft.color === color }"
                :aria-label="`رنگ ${color}`" :aria-pressed="placeDraft.color === color" @click="placeDraft.color = color" />
            </div>
          </div>
        </v-card-text>
        <v-card-actions>
          <v-btn variant="text" rounded="lg" @click="placeEditorOpen = false">انصراف</v-btn>
          <v-btn color="primary" variant="flat" rounded="lg" :disabled="!placeDraft.label.trim() || (!placeBeingEdited && !preview)"
            @click="savePlace">ذخیره</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <v-dialog :model-value="!!placeToDelete" max-width="24rem" dir="rtl" @update:model-value="!$event && (placeToDelete = null)">
      <v-card class="trip-picker__dialog" rounded="xl">
        <v-card-title>حذف مکان ذخیره‌شده</v-card-title>
        <v-card-text>مکان «{{ placeToDelete?.label }}» از فهرست شما حذف شود؟</v-card-text>
        <v-card-actions>
          <v-btn variant="text" rounded="lg" @click="placeToDelete = null">انصراف</v-btn>
          <v-btn color="error" variant="flat" rounded="lg" @click="confirmDeletePlace">حذف مکان</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <v-dialog v-model="tripEditorOpen" max-width="28rem" dir="rtl">
      <v-card class="trip-picker__dialog" rounded="xl">
        <v-card-title>ویرایش نام سفر</v-card-title>
        <v-card-text class="trip-picker__trip-editor">
          <v-text-field v-model="tripDraft.originLabel" label="نام مبدأ" variant="outlined" rounded="lg" maxlength="80" hide-details />
          <v-text-field v-model="tripDraft.destinationLabel" label="نام مقصد" variant="outlined" rounded="lg" maxlength="80" hide-details />
        </v-card-text>
        <v-card-actions>
          <v-btn variant="text" rounded="lg" @click="tripEditorOpen = false">انصراف</v-btn>
          <v-btn color="primary" variant="flat" rounded="lg"
            :disabled="!tripDraft.originLabel.trim() || !tripDraft.destinationLabel.trim()" @click="saveTrip">ثبت نام‌ها</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <v-dialog :model-value="!!tripToDelete" max-width="24rem" dir="rtl" @update:model-value="!$event && (tripToDelete = null)">
      <v-card class="trip-picker__dialog" rounded="xl">
        <v-card-title>حذف سفر از نشانک‌ها</v-card-title>
        <v-card-text>«{{ tripToDelete?.originLabel }} ← {{ tripToDelete?.destinationLabel }}» از فهرست حذف شود؟</v-card-text>
        <v-card-actions>
          <v-btn variant="text" rounded="lg" @click="tripToDelete = null">انصراف</v-btn>
          <v-btn color="error" variant="flat" rounded="lg" @click="confirmDeleteTrip">حذف سفر</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import type { GeocodeResult } from "@shared/index";
import PlaceSearchPanel from "@/components/map/PlaceSearchPanel.vue";
import SavedTripBookmarkCard from "@/components/map/SavedTripBookmarkCard.vue";
import type { usePlaceSearch } from "@/composables/use-place-search";
import type { LatLon } from "@/geo/distance";

interface Point { lat: number; lon: number }
interface SavedPlace extends Point { id: string; label: string; icon?: string; color?: string }
interface SavedTrip { id: string; origin: Point; destination: Point; originLabel: string; destinationLabel: string }
type Endpoint = "origin" | "destination";
type PickMode = "center" | "direct";

const props = defineProps<{
  canClose: boolean;
  step: Endpoint;
  pickMode: PickMode;
  mapReady: boolean;
  moving: boolean;
  preview: Point | null;
  error: string | null;
  savedPlaces: SavedPlace[];
  savedTrips: SavedTrip[];
  placeSearch: ReturnType<typeof usePlaceSearch>;
  distanceOrigin: LatLon | null;
  distanceCaption: string;
  expanded: boolean;
}>();
const emit = defineEmits<{
  "update:expanded": [value: boolean];
  "search-active": [value: boolean];
  "saved-trips-active": [value: boolean];
  close: [];
  "toggle-pick-mode": [];
  "confirm-center": [];
  "use-gps-origin": [];
  "focus-result": [place: GeocodeResult];
  "select-search-result": [place: GeocodeResult];
  "show-search-results-on-map": [];
  "select-saved-place": [place: SavedPlace];
  "select-trip": [trip: SavedTrip];
  "save-place": [place: SavedPlace];
  "delete-place": [id: string];
  "edit-trip": [trip: { id: string; originLabel: string; destinationLabel: string }];
  "delete-trip": [id: string];
}>();
const titleId = "trip-picker-title";
const view = ref<"overview" | "search" | "all-trips">("overview");
const overviewRef = ref<HTMLElement | null>(null);
const endpointName = computed(() => props.step === "origin" ? "مبدأ" : "مقصد");
const title = computed(() => props.step === "origin"
  ? props.canClose ? "تغییر مبدأ سفر" : "انتخاب مبدأ سفر"
  : "انتخاب مقصد سفر");
const stepText = computed(() => props.step === "origin"
  ? props.canClose ? "تنظیم مسیر" : "گام ۱ از ۲ · مبدأ"
  : "گام ۲ از ۲ · مقصد");
const confirmLabel = computed(() => props.step === "origin" ? "تأیید مبدأ" : "تأیید مقصد");
const mapInstruction = computed(() => props.pickMode === "center"
  ? "نقشه را زیر پین ببرید؛ برای ثبت نقطه دکمهٔ پایین را بزنید."
  : `روی نقطهٔ نقشه لمس طولانی کنید تا ${props.step === "origin" ? "مبدأ" : "مقصد"} همان‌جا انتخاب شود.`);
function setExpanded(value: boolean): void { emit("update:expanded", value); }
function openSearch(): void {
  view.value = "search";
  emit("search-active", true);
  emit("saved-trips-active", false);
  setExpanded(true);
}
function showAllTrips(): void {
  view.value = "all-trips";
  emit("search-active", false);
  emit("saved-trips-active", true);
  setExpanded(true);
  void nextTick(() => document.getElementById("trip-picker-all-trips")?.focus({ preventScroll: true }));
}
function returnToOverview(): void {
  view.value = "overview";
  emit("search-active", false);
  emit("saved-trips-active", false);
  setExpanded(false);
  void nextTick(() => overviewRef.value?.focus({ preventScroll: true }));
}
watch(() => props.step, () => {
  if (view.value !== "all-trips") returnToOverview();
});
function handleEscape(): void {
  if (view.value !== "overview") returnToOverview();
  else if (props.canClose) emit("close");
}

const placeIcons = ["mdi-home", "mdi-briefcase", "mdi-star", "mdi-heart", "mdi-map-marker", "mdi-hospital-box", "mdi-school", "mdi-cart"];
const placeColors = ["#7C3AED", "#2563EB", "#D97706", "#DB2777", "#0D9488", "#EA580C"];
const placeEditorOpen = ref(false);
const placeNameField = ref<{ focus: () => void } | null>(null);
const placeBeingEdited = ref<SavedPlace | null>(null);
const placeDraft = ref({ label: "", icon: "mdi-star", color: "#7C3AED" });
const placeToDelete = ref<SavedPlace | null>(null);
function focusPlaceName(): void { void nextTick(() => placeNameField.value?.focus()); }
function iconLabel(icon: string): string {
  return ({ "mdi-home": "خانه", "mdi-briefcase": "کار", "mdi-star": "ستاره", "mdi-heart": "قلب",
    "mdi-map-marker": "نشانگر", "mdi-hospital-box": "درمانگاه", "mdi-school": "مدرسه", "mdi-cart": "فروشگاه" } as Record<string, string>)[icon] ?? "مکان";
}
function beginSavePlace(): void {
  if (!props.preview) return;
  placeBeingEdited.value = null;
  placeDraft.value = { label: "", icon: "mdi-star", color: "#7C3AED" };
  placeEditorOpen.value = true;
}
function beginEditPlace(place: SavedPlace): void {
  placeBeingEdited.value = place;
  placeDraft.value = { label: place.label, icon: place.icon ?? "mdi-star", color: place.color ?? "#7C3AED" };
  placeEditorOpen.value = true;
}
function savePlace(): void {
  const label = placeDraft.value.label.trim();
  if (!label) return;
  const existing = placeBeingEdited.value;
  const point = existing ?? props.preview;
  if (!point) return;
  emit("save-place", { id: existing?.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    label, lat: point.lat, lon: point.lon, icon: placeDraft.value.icon, color: placeDraft.value.color });
  placeEditorOpen.value = false;
  placeBeingEdited.value = null;
}
function confirmDeletePlace(): void {
  if (!placeToDelete.value) return;
  emit("delete-place", placeToDelete.value.id);
  placeToDelete.value = null;
}

const tripEditorOpen = ref(false);
const tripBeingEdited = ref<SavedTrip | null>(null);
const tripDraft = ref({ originLabel: "", destinationLabel: "" });
const tripToDelete = ref<SavedTrip | null>(null);
function beginEditTrip(trip: SavedTrip): void {
  tripBeingEdited.value = trip;
  tripDraft.value = { originLabel: trip.originLabel, destinationLabel: trip.destinationLabel };
  tripEditorOpen.value = true;
}
function saveTrip(): void {
  const trip = tripBeingEdited.value;
  const originLabel = tripDraft.value.originLabel.trim();
  const destinationLabel = tripDraft.value.destinationLabel.trim();
  if (!trip || !originLabel || !destinationLabel) return;
  emit("edit-trip", { id: trip.id, originLabel, destinationLabel });
  tripEditorOpen.value = false;
  tripBeingEdited.value = null;
}
function beginDeleteTrip(trip: SavedTrip): void { tripToDelete.value = trip; }
function confirmDeleteTrip(): void {
  if (!tripToDelete.value) return;
  emit("delete-trip", tripToDelete.value.id);
  tripToDelete.value = null;
}
</script>

<style scoped>
.trip-picker { display: flex; width: 100%; min-width: 0; min-height: 0; pointer-events: auto; }
.trip-picker__card { display: flex; flex: 1 1 auto; min-width: 0; min-height: 0; flex-direction: column; overflow: hidden;
  border: 1px solid var(--bb-color-outline, rgba(var(--v-theme-on-surface), .12)); }
.trip-picker__header { display: flex; flex: 0 0 auto; align-items: center; justify-content: space-between; gap: .65rem;
  min-width: 0; padding: .7rem .8rem; border-bottom: 1px solid var(--bb-color-outline, rgba(var(--v-theme-on-surface), .12)); }
.trip-picker__title-wrap { display: flex; align-items: center; gap: .65rem; min-width: 0; }
.trip-picker__step-icon { display: grid; place-items: center; flex: 0 0 40px; width: 40px; height: 40px;
  border-radius: 13px; color: rgb(var(--v-theme-primary)); background: rgba(var(--v-theme-primary), .11); }
.trip-picker__title-copy { min-width: 0; }
.trip-picker__eyebrow { margin: 0; color: rgb(var(--v-theme-primary)); font-size: .8rem; font-weight: 800; line-height: 1.35; }
.trip-picker__title-copy h2 { margin: .05rem 0 0; overflow: hidden; color: rgb(var(--v-theme-on-surface)); font-size: .96rem; font-weight: 850; line-height: 1.5; text-overflow: ellipsis; white-space: nowrap; }
.trip-picker__header-actions { display: flex; align-items: center; flex: 0 0 auto; gap: .25rem; }
.trip-picker__mode { min-height: 42px; padding-inline: .6rem; white-space: nowrap; font-size: .8rem; font-weight: 750; }
.trip-picker__close { width: 44px; height: 44px; }
.trip-picker__subnav { display: flex; flex: 0 0 auto; align-items: center; justify-content: space-between; gap: .5rem;
  min-height: 44px; padding: .15rem .8rem; border-bottom: 1px solid var(--bb-color-outline, rgba(var(--v-theme-on-surface), .1)); }
.trip-picker__subnav strong { font-size: .82rem; }
.trip-picker__search { flex: 0 0 auto; min-width: 0; padding: .65rem .8rem 0; }
.trip-picker__search--results { padding-bottom: .55rem; }
.trip-picker__search-panel { width: 100%; min-width: 0; }
.trip-picker__overview, .trip-picker__all-trips { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain;
  padding: .35rem .8rem .65rem; scrollbar-width: thin; -webkit-overflow-scrolling: touch; }
.trip-picker__search-hint { margin: 0 0 .4rem; color: rgb(var(--v-theme-on-surface)); font-size: .82rem; font-weight: 550; line-height: 1.5; }
.trip-picker__section { min-width: 0; margin-top: .3rem; }
.trip-picker__section-heading { display: flex; align-items: center; justify-content: space-between; gap: .4rem; min-height: 32px; }
.trip-picker__section-heading h3 { margin: 0; font-size: .82rem; font-weight: 850; }
.trip-picker__section-heading > span { color: rgb(var(--v-theme-on-surface-variant)); font-size: .8rem; }
.trip-picker__places { display: flex; flex-wrap: nowrap; gap: .4rem; overflow-x: auto; padding: .15rem 0 .3rem; scrollbar-width: none; }
.trip-picker__places::-webkit-scrollbar { display: none; }
.trip-picker__place { display: flex; align-items: center; flex: 0 0 auto; min-width: 0; min-height: 38px; max-width: 13rem;
  border: 1px solid var(--bb-color-outline, rgba(var(--v-theme-on-surface), .14)); border-radius: 12px; background: rgb(var(--v-theme-surface)); }
.trip-picker__place-select { display: flex; align-items: center; gap: .35rem; min-width: 0; min-height: 38px; padding: .2rem .45rem;
  border: 0; border-radius: inherit; background: transparent; color: inherit; font: inherit; cursor: pointer; }
.trip-picker__place-select > span:last-child { overflow: hidden; max-width: 8rem; text-overflow: ellipsis; white-space: nowrap; font-size: .8rem; font-weight: 700; }
.trip-picker__place-icon { display: grid; place-items: center; flex: 0 0 24px; width: 24px; height: 24px; border-radius: 9px;
  color: var(--place-color, rgb(var(--v-theme-primary))); background: color-mix(in srgb, var(--place-color, rgb(var(--v-theme-primary))) 14%, transparent); }
.trip-picker__place :deep(.v-btn) { flex: 0 0 34px; width: 34px; height: 34px; }
.trip-picker__trip-list, .trip-picker__all-trips { display: flex; flex-direction: column; gap: .25rem; }
.trip-picker__empty { margin: .4rem 0; color: rgb(var(--v-theme-on-surface)); font-size: .8rem; line-height: 1.5; }
.trip-picker__footer { flex: 0 0 auto; padding: .45rem .8rem calc(.5rem + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid var(--bb-color-outline, rgba(var(--v-theme-on-surface), .12)); background: rgb(var(--v-theme-surface)); }
.trip-picker__map-hint { display: flex; align-items: flex-start; gap: .4rem; margin: 0 0 .35rem; color: rgb(var(--v-theme-on-surface)); font-size: .82rem; font-weight: 600; line-height: 1.5; }
.trip-picker__map-hint .v-icon { flex: 0 0 auto; color: rgb(var(--v-theme-primary)); }
.trip-picker__error { margin: 0 0 .35rem; color: rgb(var(--v-theme-error)); font-size: .8rem; font-weight: 750; }
.trip-picker__footer-actions { display: flex; gap: .45rem; }
.trip-picker__footer-actions :deep(.v-btn) { min-width: 0; min-height: 46px; font-weight: 800; }
.trip-picker__gps { flex: 0 1 auto; }
.trip-picker__confirm { flex: 1 1 auto; }
.trip-picker__dialog { max-height: min(88dvh, 38rem); overflow: hidden; }
.trip-picker__dialog :deep(.v-card-title) { white-space: normal; line-height: 1.45; }
.trip-picker__dialog :deep(.v-card-text) { overflow-y: auto; }
.trip-picker__dialog :deep(.v-card-actions) { flex-wrap: wrap; gap: .35rem; padding: .5rem .9rem calc(.75rem + env(safe-area-inset-bottom, 0px)); }
.trip-picker__dialog :deep(.v-card-actions .v-btn) { min-height: 44px; }
.trip-picker__dialog-group { display: grid; gap: .45rem; margin-top: .9rem; font-size: .82rem; font-weight: 750; }
.trip-picker__icon-options, .trip-picker__color-options { display: flex; flex-wrap: wrap; gap: .4rem; }
.trip-picker__icon-options :deep(.v-btn) { min-width: 42px; min-height: 42px; }
.trip-picker__color { width: 34px; height: 34px; border: 2px solid transparent; border-radius: 50%; cursor: pointer; }
.trip-picker__color--selected { outline: 2px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
.trip-picker__trip-editor { display: grid; gap: .75rem; }
.trip-picker :deep(button:focus-visible), .trip-picker :deep(.v-btn:focus-visible) { outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }

@media (max-width: 599px) {
  .trip-picker, .trip-picker__card { border-radius: 22px 22px 0 0 !important; }
  .trip-picker--expanded, .trip-picker--expanded .trip-picker__card { height: 100dvh; max-height: 100dvh; border-radius: 0 !important; }
  .trip-picker__overview { overscroll-behavior: contain; }
  .trip-picker__search--results { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
  .trip-picker__search--results :deep(.place-search) { display: flex; flex: 1 1 auto; min-height: 0; flex-direction: column; }
  .trip-picker__search--results :deep(.place-search__content) { flex: 1 1 auto; min-height: 0; max-height: none; overflow-y: auto; }
  .trip-picker__all-trips { padding-bottom: .65rem; }
}
@media (max-height: 500px) and (max-width: 599px) {
  .trip-picker:not(.trip-picker--expanded) { max-height: 88dvh; }
}
@media (prefers-reduced-motion: no-preference) {
  .trip-picker, .trip-picker__card { transition: height .28s cubic-bezier(.2, .75, .25, 1), max-height .28s ease, border-radius .22s ease; }
}
@media (forced-colors: active) {
  .trip-picker__place, .trip-picker__place-icon, .trip-picker__step-icon { border: 1px solid CanvasText; }
  .trip-picker__color--selected { outline-color: Highlight; }
}
</style>
