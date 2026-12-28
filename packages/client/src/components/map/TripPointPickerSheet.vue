<template>
  <section class="trip-picker" :class="{ 'trip-picker--expanded': expanded }"
    role="region" :aria-label="step === 'origin' ? 'انتخاب مبدأ سفر' : 'انتخاب مقصد سفر'"
    dir="rtl" ref="pickerRootRef" @keydown.esc.stop.prevent="handleEscape">
    <v-card class="trip-picker__card bb-floating-card bb-map-navigation-card" rounded="xl" elevation="3">
      <Transition name="trip-picker-subnav" mode="out-in">
        <div v-if="view === 'search'" key="search-subnav" class="trip-picker__subnav trip-picker__subnav--search">
          <v-btn icon="mdi-arrow-right" size="small" variant="text" color="primary" rounded="lg"
            :aria-label="`بازگشت به انتخاب ${endpointName}`" :title="`بازگشت به انتخاب ${endpointName}`"
            @click="returnToOverview" />
        </div>
        <div v-else-if="view === 'all-trips'" key="trips-subnav" class="trip-picker__subnav">
          <v-btn variant="text" color="primary" prepend-icon="mdi-arrow-right" rounded="lg" @click="returnToOverview">
            بازگشت به انتخاب {{ endpointName }}
          </v-btn>
          <strong>همهٔ سفرهای نشانک‌شده ({{ savedTrips.length }})</strong>
        </div>
      </Transition>

      <div v-if="view !== 'all-trips'" class="trip-picker__search" :class="{ 'trip-picker__search--results': view === 'search' }">
        <PlaceSearchPanel class="trip-picker__search-panel" :api="placeSearch" :ready="mapReady" :compact="true"
          :results-visible="view === 'search'" :distance-origin="distanceOrigin" :distance-caption="distanceCaption"
          @focus="openSearch" @select="$emit('focus-result', $event)"
          @show-all="$emit('show-search-results-on-map')" />
      </div>

      <Transition name="trip-picker-view" mode="out-in" @after-enter="afterViewEnter">
        <TransitionGroup v-if="view === 'all-trips'" key="all-trips" name="trip-picker-trip" tag="div"
          id="trip-picker-all-trips" class="trip-picker__all-trips" role="list"
          aria-label="همهٔ سفرهای نشانک‌شده" tabindex="-1">
          <SavedTripBookmarkCard v-for="trip in savedTrips" :key="trip.id" :trip="trip"
            @select="$emit('select-trip', $event)" @edit="beginEditTrip" @delete="beginDeleteTrip" />
          <p v-if="!savedTrips.length" key="empty-trips" class="trip-picker__empty">هنوز مسیری نشانک نشده است. مسیرهای پرتکرارتان را ذخیره کنید تا بعداً با یک لمس انتخاب شوند.</p>
        </TransitionGroup>

        <div v-else-if="view === 'overview'" key="overview" ref="overviewRef" class="trip-picker__overview" tabindex="-1">
          <section v-if="savedPlaces.length || preview || pickMode === 'direct'" class="trip-picker__section" aria-labelledby="saved-places-title">
            <div class="trip-picker__section-heading">
              <div class="trip-picker__section-title">
                <h3 id="saved-places-title">مکان‌های ذخیره‌شده</h3>
                <span class="trip-picker__count" :aria-label="`${savedPlaces.length} مکان ذخیره‌شده`">{{ savedPlaces.length }}</span>
              </div>
              <v-btn size="small" :variant="savePlacePickPending ? 'tonal' : 'text'" color="primary" rounded="lg"
                :prepend-icon="savePlacePickPending ? 'mdi-close' : 'mdi-bookmark-plus-outline'"
                :aria-pressed="savePlacePickPending" :aria-label="savePlacePickPending ? 'لغو انتخاب نقطه برای ذخیره' : 'ذخیرهٔ مکان'"
                :disabled="pickMode === 'center' && !preview" @click="beginSavePlace">{{ savePlacePickPending ? 'لغو انتخاب' : 'ذخیرهٔ مکان' }}</v-btn>
            </div>
            <TransitionGroup name="trip-picker-place" tag="div" class="trip-picker__places" role="list"
              aria-label="مکان‌های ذخیره‌شده" tabindex="0" @wheel="scrollSavedPlaces">
              <div v-for="(place, index) in savedPlaces" :key="place.id" class="trip-picker__place" role="listitem"
                :style="{ '--trip-picker-order': index }">
                <button type="button" class="trip-picker__place-select" :aria-label="`انتخاب ${place.label} به‌عنوان ${endpointName}`"
                  @click="$emit('select-saved-place', place)">
                  <span class="trip-picker__place-icon" :style="place.color ? { '--place-color': place.color } : undefined" aria-hidden="true">
                    <v-icon :icon="place.icon || 'mdi-map-marker-outline'" size="15" />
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
            </TransitionGroup>
          </section>
          <section v-if="savedTrips.length" class="trip-picker__section" aria-labelledby="saved-trips-title">
            <div class="trip-picker__section-heading">
              <div class="trip-picker__section-title">
                <h3 id="saved-trips-title">سفرهای نشانک‌شده</h3>
                <span class="trip-picker__count" :aria-label="`${savedTrips.length} سفر نشانک‌شده`">{{ savedTrips.length }}</span>
              </div>
              <v-btn v-if="savedTrips.length > 2" size="small" variant="text" color="primary" rounded="lg"
                @click="showAllTrips">نمایش همه ({{ savedTrips.length }})</v-btn>
            </div>
            <TransitionGroup name="trip-picker-trip" tag="div" class="trip-picker__trip-list" role="list">
              <SavedTripBookmarkCard v-for="trip in savedTrips.slice(0, 2)" :key="trip.id" :trip="trip"
                @select="$emit('select-trip', $event)" @edit="beginEditTrip" @delete="beginDeleteTrip" />
            </TransitionGroup>
          </section>
          <p v-if="!savedTrips.length" class="trip-picker__empty">سفرهای نشانک‌شده پس از ذخیرهٔ مسیر اینجا نمایش داده می‌شوند.</p>
        </div>
      </Transition>

      <Transition name="trip-picker-footer">
        <footer v-if="view !== 'all-trips' && (error || (view === 'overview' && pickMode === 'center'))" class="trip-picker__footer">
          <p v-if="error" class="trip-picker__error" role="alert">{{ error }}</p>
          <div class="trip-picker__footer-actions">
            <v-btn v-if="view === 'overview' && pickMode === 'center'" id="map-trip-picker-confirm"
              class="trip-picker__confirm" color="primary" variant="flat" rounded="lg"
              prepend-icon="mdi-check-circle-outline" :disabled="!preview || moving" @click="$emit('confirm-center')">
              {{ confirmLabel }}
            </v-btn>
          </div>
        </footer>
      </Transition>
    </v-card>

    <v-dialog v-model="placeEditorOpen" max-width="28rem" dir="rtl" @after-enter="focusPlaceName"
      @update:model-value="onPlaceEditorVisibilityChange">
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
          <v-btn variant="text" rounded="lg" @click="cancelPlaceEditor">انصراف</v-btn>
          <v-btn color="primary" variant="flat" rounded="lg" :disabled="!placeDraft.label.trim() || (!placeBeingEdited && !savePoint && !preview)"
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
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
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
  savePoint: Point | null;
  savePlacePickPending: boolean;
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
  "confirm-center": [];
  "request-save-place-point": [];
  "cancel-save-place-pick": [];
  "focus-result": [place: GeocodeResult];
  "show-search-results-on-map": [];
  "select-saved-place": [place: SavedPlace];
  "select-trip": [trip: SavedTrip];
  "save-place": [place: SavedPlace];
  "delete-place": [id: string];
  "edit-trip": [trip: { id: string; originLabel: string; destinationLabel: string }];
  "delete-trip": [id: string];
}>();
type PickerView = "overview" | "search" | "all-trips";
type InlineDimensionSnapshot = { height: string; top: string; bottom: string; overflow: string };
const view = ref<PickerView>("overview");
const pickerRootRef = ref<HTMLElement | null>(null);
const overviewRef = ref<HTMLElement | null>(null);
const endpointName = computed(() => props.step === "origin" ? "مبدأ" : "مقصد");
const confirmLabel = computed(() => props.step === "origin" ? "تأیید مبدأ" : "تأیید مقصد");
let activeHeightTransition: { id: number; view: PickerView; animations: Animation[]; host: HTMLElement; card: HTMLElement;
  hostStyle: InlineDimensionSnapshot; cardHeight: string; fromHost: number; fromCard: number } | null = null;
let heightTransitionId = 0;
function focusViewAfterEnter(element: Element): void {
  (element as HTMLElement).focus({ preventScroll: true });
}
function afterViewEnter(element: Element): void {
  beginHeightTransition();
  focusViewAfterEnter(element);
}
function snapshotDimensions(element: HTMLElement): InlineDimensionSnapshot {
  return { height: element.style.height, top: element.style.top, bottom: element.style.bottom, overflow: element.style.overflow };
}
function restoreDimensions(element: HTMLElement, snapshot: InlineDimensionSnapshot): void {
  element.style.height = snapshot.height;
  element.style.top = snapshot.top;
  element.style.bottom = snapshot.bottom;
  element.style.overflow = snapshot.overflow;
}
function clearHeightTransition(transition: NonNullable<typeof activeHeightTransition>): void {
  if (activeHeightTransition?.id !== transition.id) return;
  restoreDimensions(transition.host, transition.hostStyle);
  transition.card.style.height = transition.cardHeight;
  activeHeightTransition = null;
}
function transitionPickerState(nextView: PickerView, expanded: boolean, updateSignals: () => void): void {
  const root = pickerRootRef.value;
  const card = root?.querySelector<HTMLElement>(".trip-picker__card");
  const host = root?.closest<HTMLElement>(".user-map-view__trip-picker-host") ?? root;
  if (!host || !card || (view.value === nextView && props.expanded === expanded)) {
    updateSignals();
    if (view.value !== nextView) view.value = nextView;
    if (props.expanded !== expanded) emit("update:expanded", expanded);
    return;
  }

  // Keep both the fixed-position host and its visible card at their current
  // rendered heights while Vue replaces the view. This avoids the auto-height
  // collapse gap that `Transition mode="out-in"` would otherwise expose.
  const fromHost = host.getBoundingClientRect().height;
  const fromCard = card.getBoundingClientRect().height;
  const previous = activeHeightTransition;
  const hostStyle = previous?.host === host ? previous.hostStyle : snapshotDimensions(host);
  const cardHeight = previous?.card === card ? previous.cardHeight : card.style.height;
  previous?.animations.forEach((animation) => animation.cancel());
  const id = ++heightTransitionId;
  host.style.height = `${fromHost}px`;
  host.style.overflow = "hidden";
  card.style.height = `${fromCard}px`;

  view.value = nextView;
  emit("update:expanded", expanded);
  updateSignals();
  activeHeightTransition = { id, view: nextView, animations: [], host, card, hostStyle, cardHeight, fromHost, fromCard };
}
function beginHeightTransition(): void {
  const transition = activeHeightTransition;
  if (!transition || transition.view !== view.value || transition.animations.length) return;
  const { host, card, fromHost, fromCard, hostStyle, cardHeight } = transition;
  // The view is now mounted (out-in transitions may defer insertion until the
  // outgoing panel finishes). Measure the real target with our temporary locks
  // removed, then animate from the frozen old size without exposing a collapse.
  host.style.height = "auto";
  card.style.height = "auto";
  const toHost = host.getBoundingClientRect().height;
  const toCard = card.getBoundingClientRect().height;
  host.style.height = `${fromHost}px`;
  card.style.height = `${fromCard}px`;

  const reduceMotion = typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion || typeof host.animate !== "function" || typeof card.animate !== "function" ||
    (Math.abs(toHost - fromHost) < 1 && Math.abs(toCard - fromCard) < 1)) {
    restoreDimensions(host, hostStyle);
    card.style.height = cardHeight;
    activeHeightTransition = null;
    return;
  }

  const options: KeyframeAnimationOptions = { duration: 300, easing: "cubic-bezier(.22, .72, .2, 1)", fill: "both" };
  const animations = [
    host.animate([{ height: `${fromHost}px` }, { height: `${toHost}px` }], options),
    card.animate([{ height: `${fromCard}px` }, { height: `${toCard}px` }], options),
  ];
  const runningTransition = { ...transition, animations };
  activeHeightTransition = runningTransition;
  void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => clearHeightTransition(runningTransition));
}
function openSearch(): void {
  if (props.savePlacePickPending) emit("cancel-save-place-pick");
  transitionPickerState("search", true, () => {
    emit("search-active", true);
    emit("saved-trips-active", false);
  });
}
function showAllTrips(): void {
  if (props.savePlacePickPending) emit("cancel-save-place-pick");
  transitionPickerState("all-trips", true, () => {
    emit("search-active", false);
    emit("saved-trips-active", true);
  });
  void nextTick(() => document.getElementById("trip-picker-all-trips")?.focus({ preventScroll: true }));
}
function returnToOverview(): void {
  transitionPickerState("overview", false, () => {
    emit("search-active", false);
    emit("saved-trips-active", false);
  });
  void nextTick(() => overviewRef.value?.focus({ preventScroll: true }));
}
onBeforeUnmount(() => {
  const transition = activeHeightTransition;
  if (!transition) return;
  transition.animations.forEach((animation) => animation.cancel());
  clearHeightTransition(transition);
});
watch(() => props.step, () => {
  if (view.value !== "all-trips") returnToOverview();
});
function handleEscape(): void {
  if (props.savePlacePickPending) emit("cancel-save-place-pick");
  else if (view.value !== "overview") returnToOverview();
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
function openSavePlaceEditor(): void {
  placeBeingEdited.value = null;
  placeDraft.value = { label: "", icon: "mdi-star", color: "#7C3AED" };
  placeEditorOpen.value = true;
}
function beginSavePlace(): void {
  if (props.savePlacePickPending) {
    emit("cancel-save-place-pick");
    return;
  }
  if (props.preview || props.savePoint) {
    openSavePlaceEditor();
    return;
  }
  if (props.pickMode === "direct") emit("request-save-place-point");
}
function onPlaceEditorVisibilityChange(open: boolean): void {
  placeEditorOpen.value = open;
  if (!open && props.savePoint) emit("cancel-save-place-pick");
}
function cancelPlaceEditor(): void { onPlaceEditorVisibilityChange(false); }
watch(() => props.savePoint, (point) => {
  if (point) openSavePlaceEditor();
});
function scrollSavedPlaces(event: WheelEvent): void {
  const list = event.currentTarget as HTMLElement;
  if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || list.scrollWidth <= list.clientWidth) return;
  event.preventDefault();
  list.scrollBy({ left: event.deltaY, behavior: "auto" });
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
  const point = existing ?? props.savePoint ?? props.preview;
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
.trip-picker__subnav { display: flex; flex: 0 0 auto; align-items: center; justify-content: space-between; gap: .5rem;
  min-height: 44px; padding: .15rem .8rem; border-bottom: 1px solid var(--bb-color-outline, rgba(var(--v-theme-on-surface), .1)); }
.trip-picker__subnav strong { font-size: .82rem; }
.trip-picker__subnav--search { justify-content: flex-end; }
.trip-picker__search { flex: 0 0 auto; min-width: 0; padding: .65rem .8rem 0; }
.trip-picker__search--results { padding-bottom: .55rem; }
.trip-picker__search-panel { width: 100%; min-width: 0; }
.trip-picker__overview, .trip-picker__all-trips { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain;
  padding: .35rem .8rem .65rem; scrollbar-width: thin; -webkit-overflow-scrolling: touch; }
.trip-picker__section { width: 100%; min-width: 0; margin-top: .3rem; }
.trip-picker__section-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .4rem; min-height: 32px; }
.trip-picker__section-title { display: flex; align-items: center; gap: .4rem; min-width: 0; }
.trip-picker__section-heading h3 { margin: 0; font-size: .82rem; font-weight: 850; }
.trip-picker__count { display: inline-grid; place-items: center; flex: 0 0 auto; min-width: 1.15rem; height: 1.15rem;
  padding-inline: .28rem; border: 0; border-radius: 999px; background: rgba(var(--v-theme-primary), .14);
  color: rgb(var(--v-theme-on-surface)); font-size: .66rem; font-variant-numeric: tabular-nums; font-weight: 800; line-height: 1; }
.trip-picker__places { display: flex; flex-wrap: nowrap; gap: .3rem; width: 100%; min-width: 0;
  overflow-x: auto; overflow-y: hidden; padding: .15rem 0 .35rem; scrollbar-width: thin;
  scrollbar-color: rgba(var(--v-theme-primary), .45) transparent; scroll-snap-type: x proximity; }
.trip-picker__places::-webkit-scrollbar { height: 5px; }
.trip-picker__places::-webkit-scrollbar-thumb { border-radius: 999px; background: rgba(var(--v-theme-primary), .42); }
.trip-picker__places::-webkit-scrollbar-track { background: transparent; }
.trip-picker__place { display: flex; align-items: center; flex: 0 0 auto; min-width: 0; min-height: 30px; max-width: 10rem;
  border: 1px solid rgba(var(--v-theme-on-surface), .08); border-radius: 10px; background: rgb(var(--v-theme-surface));
  scroll-snap-align: start; }
.trip-picker__place-select { display: flex; align-items: center; gap: .15rem; min-width: 0; min-height: 30px; padding: .08rem .16rem;
  border: 0; border-radius: inherit; background: transparent; color: inherit; font: inherit; cursor: pointer; }
.trip-picker__place-select > span:last-child { overflow: hidden; max-width: 6.5rem; text-overflow: ellipsis; white-space: nowrap; font-size: .72rem; font-weight: 700; }
.trip-picker__place-icon { display: grid; place-items: center; flex: 0 0 18px; width: 18px; height: 18px; border-radius: 7px;
  color: var(--place-color, rgb(var(--v-theme-primary))); background: color-mix(in srgb, var(--place-color, rgb(var(--v-theme-primary))) 12%, transparent); }
.trip-picker__place :deep(.v-btn) { flex: 0 0 28px; width: 28px; height: 28px; }
.trip-picker__trip-list, .trip-picker__all-trips { display: flex; flex-direction: column; gap: .25rem; }
.trip-picker__empty { margin: .4rem 0; color: rgb(var(--v-theme-on-surface)); font-size: .8rem; line-height: 1.5; }
.trip-picker__footer { flex: 0 0 auto; padding: .35rem .7rem calc(.4rem + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid var(--bb-color-outline, rgba(var(--v-theme-on-surface), .12)); background: rgb(var(--v-theme-surface)); }
.trip-picker__error { margin: 0 0 .35rem; color: rgb(var(--v-theme-error)); font-size: .8rem; font-weight: 750; }
.trip-picker__footer-actions { display: flex; gap: .35rem; }
.trip-picker__footer-actions :deep(.v-btn) { min-width: 0; min-height: 40px; height: 40px; padding-inline: .7rem; font-size: .82rem; font-weight: 700; }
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
  .trip-picker__overview { overscroll-behavior: contain; padding-inline: .25rem; }
  .trip-picker__places { flex-direction: row; overflow-x: auto; overflow-y: hidden; max-width: 100%; padding-inline: .1rem; }
  .trip-picker__place { flex: 0 0 auto; max-width: 8rem; }
  .trip-picker__place-select > span:last-child { max-width: 4.5rem; }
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
  .trip-picker-view-enter-active, .trip-picker-view-leave-active,
  .trip-picker-subnav-enter-active, .trip-picker-subnav-leave-active,
  .trip-picker-footer-enter-active, .trip-picker-footer-leave-active {
    transition: opacity .18s ease, transform .22s cubic-bezier(.2, .75, .25, 1);
  }
  .trip-picker-view-enter-from, .trip-picker-view-leave-to,
  .trip-picker-subnav-enter-from, .trip-picker-subnav-leave-to,
  .trip-picker-footer-enter-from, .trip-picker-footer-leave-to { opacity: 0; transform: translateY(7px); }
  .trip-picker-place-enter-active, .trip-picker-place-leave-active,
  .trip-picker-trip-enter-active, .trip-picker-trip-leave-active {
    transition: opacity .2s ease, transform .22s cubic-bezier(.2, .75, .25, 1);
    transition-delay: calc(var(--trip-picker-order, 0) * 28ms);
  }
  .trip-picker-place-enter-from, .trip-picker-place-leave-to,
  .trip-picker-trip-enter-from, .trip-picker-trip-leave-to { opacity: 0; transform: translateY(6px) scale(.98); }
  .trip-picker-place-move, .trip-picker-trip-move { transition: transform .22s cubic-bezier(.2, .75, .25, 1); }
}
@media (forced-colors: active) {
  .trip-picker__place, .trip-picker__place-icon { border: 1px solid CanvasText; }
  .trip-picker__color--selected { outline-color: Highlight; }
}
</style>
