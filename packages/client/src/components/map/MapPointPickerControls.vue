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
      <div class="point-picker__methods" role="group" :aria-label="`روش انتخاب ${place}`">
        <button type="button" class="point-picker__method" :aria-pressed="mode === 'direct'" :disabled="disabled"
          @click="$emit('mode', 'direct')">
          <v-icon icon="mdi-gesture-tap" size="20" aria-hidden="true" />
          <span>{{ directLabel }}</span>
        </button>
        <button :id="centerId" type="button" class="point-picker__method" :aria-pressed="mode === 'center'" :disabled="disabled"
          @click="$emit('mode', 'center')">
          <v-icon icon="mdi-crosshairs" size="20" aria-hidden="true" />
          <span>پین ثابت</span>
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
      <button type="button" class="point-picker__keyboard" :disabled="!canFocusMap || disabled"
        aria-label="حرکت نقشه با صفحه‌کلید" title="حرکت نقشه با صفحه‌کلید" @click="$emit('focus-map')">
        <v-icon icon="mdi-keyboard-outline" size="18" aria-hidden="true" /> <span>حرکت با صفحه‌کلید</span>
      </button>
    </footer>
  </section>
</template>

<script setup lang="ts">
import type { MapPickMode, PickedMapPoint } from "@/map/center-pin";

defineProps<{
  place: string;
  mode: MapPickMode;
  preview: PickedMapPoint | null;
  directLabel: string;
  directHint: string;
  confirmId: string;
  centerId?: string;
  cancelId?: string;
  error?: string | null;
  confirmed?: boolean;
  disabled?: boolean;
  canFocusMap?: boolean;
  overlay?: boolean;
}>();
defineEmits<{
  mode: [mode: MapPickMode];
  confirm: [];
  cancel: [];
  'focus-map': [];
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
.point-picker__guide { display: flex; align-items: flex-start; gap: .55rem; padding-top: .65rem; }
.point-picker__guide p { margin: 0; min-width: 0; }
.point-picker__step { flex: none; border-radius: 6px; padding: .06rem .35rem; background: rgba(var(--v-theme-primary), .12);
  color: rgb(var(--v-theme-primary)); font-size: .8rem; font-weight: 800; }
.point-picker__center { margin-top: .6rem; padding-top: .55rem; border-top: 1px solid var(--bb-color-outline, rgba(var(--v-theme-on-surface), .18)); }
.point-picker__location { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0 .5rem; }
.point-picker__location-label { font-weight: 700; }
.point-picker__coordinates { font: 600 .8rem/1.5 ui-monospace, SFMono-Regular, monospace; unicode-bidi: isolate; }
.point-picker__location small { opacity: .75; }
.point-picker__success { display: flex; align-items: center; gap: .3rem; margin: .3rem 0 0; color: rgb(var(--v-theme-success)); font-weight: 700; }
.point-picker__error { margin: .45rem 0 0; color: rgb(var(--v-theme-error)); font-weight: 700; }
.point-picker__footer { position: sticky; bottom: 0; display: flex; flex-wrap: wrap; align-items: center; gap: .35rem;
  padding: .55rem .85rem .7rem; border-top: 1px solid var(--bb-color-outline, rgba(var(--v-theme-on-surface), .18));
  background: rgb(var(--v-theme-surface)); }
.point-picker__confirm { flex: 1 1 10rem; display: flex; justify-content: center; align-items: center; gap: .35rem;
  min-height: 44px; padding: .4rem .7rem; border: 0; border-radius: 11px;
  background: rgb(var(--v-theme-primary)); color: rgb(var(--v-theme-on-primary)); }
.point-picker__keyboard { flex: 0 1 auto; display: flex; align-items: center; gap: .3rem;
  min-height: 44px; padding: .35rem .4rem; border: 0; border-radius: 10px;
  background: transparent; color: rgb(var(--v-theme-primary)); }
@media (max-width: 599px) {
  .point-picker__footer { padding-bottom: .55rem; flex-wrap: nowrap; }
  .point-picker__confirm { min-width: 0; flex: 1; }
  .point-picker__keyboard { flex: none; justify-content: center; width: 44px; padding: 0; }
  .point-picker__keyboard span { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
}
@media (forced-colors: active) {
  .point-picker { border-color: CanvasText; }
  .point-picker__method[aria-pressed="true"], .point-picker__confirm { background: Highlight; color: HighlightText; border-color: Highlight; }
  .point-picker__method[aria-pressed="true"] { outline: 1px solid Highlight; }
}
</style>
