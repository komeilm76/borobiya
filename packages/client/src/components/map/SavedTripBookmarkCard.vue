<template>
  <article class="saved-trip-card" role="listitem">
    <button class="saved-trip-card__select" type="button" @click="$emit('select', trip)">
      <span class="saved-trip-card__icon" aria-hidden="true"><v-icon icon="mdi-map-marker-path" size="21" /></span>
      <span class="saved-trip-card__details">
        <span class="saved-trip-card__route">
          <span class="saved-trip-card__origin">{{ trip.originLabel }}</span>
          <v-icon icon="mdi-arrow-left" size="16" aria-hidden="true" />
          <strong>{{ trip.destinationLabel }}</strong>
        </span>
        <span class="saved-trip-card__caption">مبدأ سفر <span aria-hidden="true">·</span> مقصد سفر</span>
      </span>
      <v-icon class="saved-trip-card__open" icon="mdi-chevron-left" size="20" aria-hidden="true" />
    </button>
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

defineProps<{ trip: SavedTripCardModel }>();
defineEmits<{
  select: [trip: SavedTripCardModel];
  edit: [trip: SavedTripCardModel];
  delete: [trip: SavedTripCardModel];
}>();
</script>

<style scoped>
.saved-trip-card {
  display: flex; align-items: stretch; min-width: 0; gap: .15rem;
  border: 1px solid var(--bb-color-outline, rgba(var(--v-theme-on-surface), .16));
  border-radius: 15px; background: rgb(var(--v-theme-surface));
  box-shadow: 0 2px 8px rgba(8, 21, 38, .08);
}
.saved-trip-card__select {
  display: flex; flex: 1; align-items: center; min-width: 0; gap: .65rem;
  padding: .55rem .65rem; border: 0; border-radius: inherit; color: inherit;
  background: transparent; text-align: start; font: inherit; cursor: pointer;
}
.saved-trip-card__select:hover { background: rgba(var(--v-theme-primary), .055); }
.saved-trip-card__select:focus-visible, .saved-trip-card__menu:focus-visible {
  outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: -2px;
}
.saved-trip-card__icon {
  display: grid; place-items: center; flex: 0 0 38px; width: 38px; height: 38px;
  border-radius: 12px; color: rgb(var(--v-theme-primary)); background: rgba(var(--v-theme-primary), .12);
}
.saved-trip-card__details { display: grid; flex: 1; min-width: 0; gap: .12rem; }
.saved-trip-card__route { display: flex; align-items: center; min-width: 0; gap: .3rem; font-size: .88rem; font-weight: 650; }
.saved-trip-card__route > :is(span, strong) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.saved-trip-card__route strong { font-weight: 800; }
.saved-trip-card__route .v-icon { flex: 0 0 auto; color: rgb(var(--v-theme-primary)); }
.saved-trip-card__caption { color: var(--bb-color-muted, rgba(var(--v-theme-on-surface), .65)); font-size: .8rem; }
.saved-trip-card__open { flex: 0 0 auto; color: rgb(var(--v-theme-primary)); }
.saved-trip-card__menu { align-self: center; flex: 0 0 40px; width: 40px; height: 40px; margin-inline-end: .25rem; }
@media (forced-colors: active) {
  .saved-trip-card { border-color: CanvasText; }
  .saved-trip-card__icon { border: 1px solid CanvasText; }
}
</style>
