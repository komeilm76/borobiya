<template>
  <article class="saved-trip-card" role="listitem">
    <div class="saved-trip-card__select" role="button" tabindex="0"
      @click="selectTrip" @keydown.enter.prevent="selectTrip" @keydown.space.prevent="selectTrip">
      <span class="saved-trip-card__icon" aria-hidden="true"><v-icon icon="mdi-map-marker-path" size="21" /></span>
      <span class="saved-trip-card__details">
        <span class="saved-trip-card__route">
          <span class="saved-trip-card__origin">{{ trip.originLabel }}</span>
          <v-icon icon="mdi-arrow-left" size="16" aria-hidden="true" />
          <strong>{{ trip.destinationLabel }}</strong>
        </span>
      </span>
    </div>
    <v-menu location="bottom end">
      <template #activator="{ props: menuProps }">
        <v-btn v-bind="menuProps" class="saved-trip-card__menu" icon="mdi-dots-vertical" size="small" variant="text"
          :aria-label="`گزینه‌های سفر ${trip.originLabel} به ${trip.destinationLabel}`" title="گزینه‌های سفر" @click.stop />
      </template>
      <v-list density="compact" dir="rtl">
        <v-list-item prepend-icon="mdi-pencil-outline" title="ویرایش نام‌ها" @click="$emit('edit', trip)" />
        <v-list-item prepend-icon="mdi-delete-outline" title="حذف از نشانک‌ها" base-color="error" @click="$emit('delete', trip)" />
      </v-list>
    </v-menu>
  </article>
</template>

<script setup lang="ts">
interface SavedTripCardModel {
  id: string;
  origin: { lat: number; lon: number };
  destination: { lat: number; lon: number };
  originLabel: string;
  destinationLabel: string;
}

const props = defineProps<{ trip: SavedTripCardModel }>();
const emit = defineEmits<{
  select: [trip: SavedTripCardModel];
  edit: [trip: SavedTripCardModel];
  delete: [trip: SavedTripCardModel];
}>();
function selectTrip(): void {
  emit("select", props.trip);
}
</script>

<style scoped>
.saved-trip-card {
  display: flex; align-items: stretch; min-width: 0; gap: .1rem;
  border: 1px solid var(--bb-color-outline, rgba(var(--v-theme-on-surface), .16));
  border-radius: 13px; background: rgb(var(--v-theme-surface));
  box-shadow: 0 1px 5px rgba(8, 21, 38, .07);
}
.saved-trip-card__select {
  display: flex; flex: 1; align-items: center; min-width: 0; gap: .5rem;
  padding: .35rem .5rem; border: 0; border-radius: inherit; color: inherit;
  background: transparent; text-align: start; font: inherit; cursor: pointer;
  transition: background-color .15s ease;
}
.saved-trip-card__select:hover, .saved-trip-card__select:active { background: rgba(var(--v-theme-primary), .055); }
.saved-trip-card__select:focus-visible, .saved-trip-card__menu:focus-visible {
  outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: -2px;
}
.saved-trip-card__icon {
  display: grid; place-items: center; flex: 0 0 34px; width: 34px; height: 34px;
  border-radius: 10px; color: rgb(var(--v-theme-primary)); background: rgba(var(--v-theme-primary), .12);
}
.saved-trip-card__details { display: grid; flex: 1; min-width: 0; gap: .12rem; }
.saved-trip-card__route { display: flex; align-items: center; min-width: 0; gap: .3rem; font-size: .88rem; font-weight: 650; }
.saved-trip-card__route > :is(span, strong) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.saved-trip-card__route strong { font-weight: 800; }
.saved-trip-card__route .v-icon { flex: 0 0 auto; color: rgb(var(--v-theme-primary)); }
.saved-trip-card__menu { align-self: center; flex: 0 0 40px; width: 40px; height: 40px; margin-inline-end: .25rem; }
@media (forced-colors: active) {
  .saved-trip-card { border-color: CanvasText; }
  .saved-trip-card__icon { border: 1px solid CanvasText; }
}
</style>
