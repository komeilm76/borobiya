<template>
  <section class="point-picker" :class="{ 'point-picker--overlay': overlay }" dir="rtl" :aria-label="`انتخاب ${place}`">
    <header class="point-picker__header">
      <span class="point-picker__mark" aria-hidden="true"><v-icon icon="mdi-map-marker-radius-outline" size="21" /></span>
      <div class="point-picker__heading">
        <small>انتخاب روی نقشه</small>
        <h3>{{ place }}</h3>
      </div>
      <button v-if="cancelId" :id="cancelId" type="button" class="point-picker__close"
        :aria-label="`لغو انتخاب ${place}`" @click="$emit('cancel')">
        <v-icon icon="mdi-close" size="20" aria-hidden="true" />
      </button>
    </header>

    <div class="point-picker__body">
      <div class="point-picker__methods" role="group" aria-label="روش انتخاب موقعیت">
        <button v-if="centerLabel" :id="centerId" type="button" class="point-picker__method"
          :class="{ 'point-picker__method--active': mode === 'center' }"
          :aria-pressed="mode === 'center'" :disabled="disabled" @click="$emit('mode', 'center')">
          <v-icon icon="mdi-map-marker-outline" size="18" aria-hidden="true" />
          <span>{{ centerLabel }}</span>
        </button>
        <button type="button" class="point-picker__method"
          :class="{ 'point-picker__method--active': mode === 'direct' }"
          :aria-pressed="mode === 'direct'" :disabled="disabled" @click="$emit('mode', 'direct')">
          <v-icon icon="mdi-gesture-tap" size="18" aria-hidden="true" />
          <span>{{ directLabel }}</span>
        </button>
      </div>
      <div v-if="gpsLabel" class="point-picker__gps-row">
        <button type="button" class="point-picker__gps" :disabled="disabled || gpsDisabled" @click="$emit('gps')">
          <v-icon icon="mdi-crosshairs-gps" size="18" aria-hidden="true" />
          <span>{{ gpsLabel }}</span>
        </button>
      </div>
      <div class="point-picker__guide">
        <span class="point-picker__step" aria-hidden="true">{{ mode === 'center' ? '۱ ← ۲' : '۱' }}</span>
        <p v-if="mode === 'center'">نقشه را حرکت دهید تا محل زیر پین قرار بگیرد؛ سپس آن را تأیید کنید.</p>
        <p v-else>{{ directHint }}</p>
      </div>
      <slot name="map" />
      <div v-if="mode === 'center'" class="point-picker__center">
        <div class="point-picker__location">
          <span class="point-picker__location-label">{{ confirmed ? 'موقعیت ثبت‌شده' : preview ? 'موقعیت زیر پین' : 'در حال جابه‌جایی نقشه' }}</span>
          <bdi v-if="preview" dir="ltr" class="point-picker__coordinates">{{ preview.lat.toFixed(6) }}, {{ preview.lon.toFixed(6) }}</bdi>
          <small v-else>بعد از توقف نقشه، تأیید فعال می‌شود.</small>
        </div>
        <p v-if="confirmed" class="point-picker__success" role="status">
          <v-icon icon="mdi-check-circle" size="17" aria-hidden="true" /> محل انتخاب شد؛ برای تغییر، نقشه را جابه‌جا کنید.
        </p>
      </div>
      <p v-if="error" class="point-picker__error" role="alert">{{ error }}</p>
    </div>

    <footer v-if="mode === 'center'" class="point-picker__footer">
      <button :id="confirmId" type="button" class="point-picker__confirm" :disabled="!preview || disabled"
        @click="$emit('confirm')">
        <v-icon icon="mdi-check" size="20" aria-hidden="true" /> {{ confirmed ? 'تأیید دوبارهٔ محل' : `تأیید ${place}` }}
      </button>
    </footer>
  </section>
</template>

<script setup lang="ts">
import type { MapPickMode, PickedMapPoint } from "@/map/center-pin";

withDefaults(defineProps<{
  place: string;
  mode: MapPickMode;
  preview: PickedMapPoint | null;
  directLabel: string;
  directHint: string;
  confirmId: string;
  centerLabel?: string;
  centerId?: string;
  cancelId?: string;
  error?: string | null;
  confirmed?: boolean;
  disabled?: boolean;
  overlay?: boolean;
  gpsLabel?: string;
  gpsDisabled?: boolean;
}>(), {
  centerLabel: "پین ثابت"
});
defineEmits<{
  mode: [mode: MapPickMode];
  confirm: [];
  cancel: [];
  gps: [];
}>();
</script>

<style scoped>
.point-picker {
  min-width: 0; border: 1px solid var(--bb-color-outline, rgba(var(--v-theme-on-surface), .18));
  border-radius: 18px; background: rgb(var(--v-theme-surface)); color: rgb(var(--v-theme-on-surface));
  overflow: auto; overscroll-behavior: contain;
  font: 400 .875rem/1.5 var(--bb-font-family, "Vazirmatn", sans-serif);
}
.point-picker--overlay { box-shadow: var(--bb-shadow-overlay); }
.point-picker__header { display: flex; align-items: center; gap: .65rem; padding: .7rem .85rem .55rem; }
.point-picker__mark { flex: none; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 11px;
  color: rgb(var(--v-theme-primary)); background: rgba(var(--v-theme-primary), .12); }
.point-picker__heading { flex: 1; min-width: 0; }
.point-picker__heading small { display: block; font-size: .8rem; opacity: .8; }
.point-picker__heading h3 { margin: 0; font-size: 1rem; line-height: 1.3; font-weight: 800; }
.point-picker button { font: inherit; font-weight: 700; cursor: pointer; touch-action: manipulation; }
.point-picker button:focus-visible { outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: -3px; }
.point-picker button:disabled { opacity: .5; cursor: not-allowed; }
.point-picker__close { display: grid; place-items: center; flex: none; width: 44px; height: 44px; border: 0;
  border-radius: 12px; background: transparent; color: inherit; }
.point-picker__body { padding: 0 .85rem .6rem; }
.point-picker__methods { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .35rem; padding: .25rem;
  border-radius: 13px; background: var(--bb-color-inset, rgba(var(--v-theme-on-surface), .08)); }
.point-picker__method { display: flex; justify-content: center; align-items: center; gap: .3rem;
  min-width: 0; min-height: 44px; padding: .3rem .35rem; border: 1px solid transparent; border-radius: 10px;
  background: transparent; color: inherit; }
.point-picker__method[aria-pressed="true"] { border-color: var(--bb-color-outline, rgba(var(--v-theme-on-surface), .18));
  background: rgb(var(--v-theme-surface)); color: rgb(var(--v-theme-primary)); box-shadow: 0 1px 4px rgba(0, 0, 0, .13); }
.point-picker__method:hover:not(:disabled) { background: rgba(var(--v-theme-primary), .08); }
.point-picker__method[aria-pressed="true"]:hover:not(:disabled) { background: rgb(var(--v-theme-surface)); }
.point-picker__method:active:not(:disabled) { transform: scale(.98); }
.point-picker__method:focus-visible { outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
.point-picker__guide { display: flex; align-items: flex-start; gap: .55rem; padding-top: .65rem; }
.point-picker__guide p { margin: 0; min-width: 0; color: var(--bb-color-muted); font-size: .8rem; line-height: 1.45; }
.point-picker__step { flex: none; border-radius: 6px; padding: .06rem .35rem; background: rgba(var(--v-theme-primary), .12);
  color: rgb(var(--v-theme-primary)); font-size: .8rem; font-weight: 800; }
.point-picker__center { margin-top: .6rem; padding-top: .55rem; border-top: 1px solid var(--bb-color-outline, rgba(var(--v-theme-on-surface), .18)); }
.point-picker__location { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0 .5rem; }
.point-picker__location-label { font-weight: 700; }
.point-picker__coordinates { font: 600 .8rem/1.5 ui-monospace, SFMono-Regular, monospace; unicode-bidi: isolate; }
.point-picker__location small { opacity: .75; }
.point-picker__success { display: flex; align-items: center; gap: .3rem; margin: .3rem 0 0; color: rgb(var(--v-theme-success)); font-weight: 700; }
.point-picker__error { margin: .45rem 0 0; color: rgb(var(--v-theme-error)); font-weight: 700; }
.point-picker__footer { position: sticky; bottom: 0;
  padding: .55rem .85rem .7rem; border-top: 1px solid var(--bb-color-outline, rgba(var(--v-theme-on-surface), .18));
  background: rgb(var(--v-theme-surface)); }
.point-picker__confirm { width: 100%; min-width: 0; display: flex; justify-content: center; align-items: center; gap: .35rem;
  min-height: 44px; padding: .4rem .7rem; border: 0; border-radius: 11px;
  background: rgb(var(--v-theme-primary)); color: rgb(var(--v-theme-on-primary)); }
@media (max-width: 599px) {
  .point-picker__footer { padding-bottom: .55rem; }
}
@media (forced-colors: active) {
  .point-picker { border-color: CanvasText; }
  .point-picker__method[aria-pressed="true"], .point-picker__confirm { background: Highlight; color: HighlightText; border-color: Highlight; }
  .point-picker__method[aria-pressed="true"] { outline: 1px solid Highlight; }
}
</style>
