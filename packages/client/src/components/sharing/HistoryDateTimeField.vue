<template>
  <div ref="host" class="history-date-time">
    <span class="history-date-time__label">{{ label }}</span>
    <div class="history-date-time__controls">
      <v-dialog v-model="calendarOpen" :close-on-back="!managedBack" :data-v2-secondary="managedBack ? '' : undefined" :fullscreen="$vuetify.display.smAndDown" max-width="360" scrollable :aria-label="`${label}، تاریخ میلادی`" @after-leave="restoreFocus('date')">
        <template #activator="{ props: activator }">
          <v-text-field
            :model-value="dateLabel"
            :label="`${label}، تاریخ میلادی`"
            :aria-label="`${label}، تاریخ میلادی`"
            prepend-inner-icon="mdi-calendar-month-outline"
            readonly
            :disabled="disabled"
            density="comfortable"
            variant="outlined"
            rounded="lg"
            hide-details
            v-bind="activator"
          />
        </template>
        <v-card class="history-date-time__picker" rounded="xl">
          <v-card-title>{{ label }}، تاریخ میلادی</v-card-title>
          <v-card-text>
            <v-date-picker
              :model-value="dateForPicker(modelValue)"
              :min="dateForPicker(min ?? '')"
              :max="dateForPicker(max ?? '')"
              hide-header
              width="100%"
              @update:model-value="chooseDate"
            >
              <template #controls="controls">
                <div class="history-date-time__calendar-nav" role="group" aria-label="ماه و سال میلادی">
                  <v-btn icon="mdi-chevron-right" width="44" height="44" variant="text" aria-label="ماه قبل"
                    :disabled="disabled || controls.disabled.includes('prev-month')" @click="controls.prevMonth" />
                  <v-btn variant="text" min-height="44" :aria-label="`${controls.monthText}؛ انتخاب ماه`"
                    :disabled="disabled || controls.disabled.includes('text')" @click="controls.openMonths">{{ controls.monthText }}</v-btn>
                  <v-btn variant="text" min-height="44" :aria-label="`${controls.yearText}؛ انتخاب سال`"
                    :disabled="disabled || controls.disabled.includes('mode')" @click="controls.openYears">{{ controls.yearText }}</v-btn>
                  <v-btn icon="mdi-chevron-left" width="44" height="44" variant="text" aria-label="ماه بعد"
                    :disabled="disabled || controls.disabled.includes('next-month')" @click="controls.nextMonth" />
                </div>
              </template>
            </v-date-picker>
          </v-card-text>
          <v-card-actions><v-spacer /><v-btn variant="text" @click="calendarOpen = false">بستن</v-btn></v-card-actions>
        </v-card>
      </v-dialog>
      <v-dialog v-model="clockOpen" :close-on-back="!managedBack" :data-v2-secondary="managedBack ? '' : undefined" max-width="360" scrollable :aria-label="`${label}، ساعت`" @after-leave="restoreFocus('time')">
        <template #activator="{ props: activator }">
          <v-text-field
            :model-value="modelValue.slice(11)"
            :label="`${label}، ساعت`"
            :aria-label="`${label}، ساعت`"
            prepend-inner-icon="mdi-clock-outline"
            readonly
            :disabled="disabled"
            density="comfortable"
            variant="outlined"
            rounded="lg"
            hide-details
            v-bind="activator"
          />
        </template>
        <v-card class="history-date-time__picker" rounded="xl">
          <v-card-title>{{ label }}، ساعت</v-card-title>
          <v-card-text>
            <v-time-picker
              :model-value="modelValue.slice(11)"
              format="24hr"
              variant="input"
              :min="clockMin"
              :max="clockMax"
              width="100%"
              @update:model-value="chooseTime"
            />
          </v-card-text>
          <v-card-actions><v-spacer /><v-btn variant="text" @click="clockOpen = false">تأیید</v-btn></v-card-actions>
        </v-card>
      </v-dialog>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onScopeDispose, ref, watch } from "vue";
import { dateForPicker, withPickerDate, withPickerTime } from "@/sharing/history-date-time";

const props = defineProps<{ label: string; modelValue: string; min?: string; max?: string; disabled?: boolean; managedBack?: boolean; active?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
const host = ref<HTMLElement | null>(null);
let disposed = false;
onScopeDispose(() => { disposed = true; });
function restoreFocus(kind: "date" | "time"): void {
  if (!props.managedBack) return;
  void nextTick(() => {
    if (!disposed && !props.disabled && props.active !== false && !calendarOpen.value && !clockOpen.value)
      host.value?.querySelectorAll<HTMLInputElement>("input")[kind === "date" ? 0 : 1]?.focus({ preventScroll: true });
  });
}
const calendarOpen = ref(false);
const clockOpen = ref(false);
function dismiss(): boolean {
  if (clockOpen.value) { clockOpen.value = false; return true; }
  if (calendarOpen.value) { calendarOpen.value = false; return true; }
  return false;
}
defineExpose({ dismiss });
watch(() => props.disabled || props.active === false, inactive => {
  if (inactive) { calendarOpen.value = false; clockOpen.value = false; }
}, { flush: "sync" });
const dateLabel = computed(() => {
  const date = dateForPicker(props.modelValue);
  return date ? new Intl.DateTimeFormat("fa-IR-u-ca-gregory", { year: "numeric", month: "2-digit", day: "2-digit" }).format(date) : "";
});
const clockMin = computed(() => props.min?.slice(0, 10) === props.modelValue.slice(0, 10) ? props.min.slice(11) : undefined);
const clockMax = computed(() => props.max?.slice(0, 10) === props.modelValue.slice(0, 10) ? props.max.slice(11) : undefined);

function chooseDate(date: unknown): void {
  if (disposed || props.disabled || props.active === false) return;
  const value = withPickerDate(props.modelValue, date);
  if (value === null) return;
  if (value !== props.modelValue) emit("update:modelValue", value);
  calendarOpen.value = false;
}
function chooseTime(time: unknown): void {
  if (disposed || props.disabled || props.active === false) return;
  const value = withPickerTime(props.modelValue, time);
  if (value !== null && value !== props.modelValue) emit("update:modelValue", value);
}
</script>

<style scoped>
.history-date-time { min-width: 0; }
.history-date-time__label { display: block; color: var(--bb-color-muted); font-size: var(--bb-sharing-font-caption); font-weight: var(--bb-weight-bold); margin-bottom: var(--bb-rhythm-r035); }
.history-date-time__controls { display: grid; grid-template-columns: minmax(0, 1fr) minmax(6.5rem, .6fr); gap: var(--bb-rhythm-r050); }
.history-date-time__controls :deep(.v-field__input) { min-width: 0; }
.history-date-time__calendar-nav { display: flex; align-items: center; justify-content: space-between; gap: 2px; width: 100%; }
.history-date-time__calendar-nav :deep(.v-btn) { flex-shrink: 0; }
.history-date-time__picker { min-height: 0; }
.history-date-time__picker :deep(.v-card-text) { min-height: 0; overflow-y: auto; padding: var(--bb-rhythm-r050); }
.history-date-time__picker :deep(.v-date-picker),
.history-date-time__picker :deep(.v-time-picker) { max-width: 100%; box-shadow: none; }
.history-date-time__picker :deep(.v-card-actions .v-btn) { min-height: 44px; }
@media (max-width: 400px) { .history-date-time__controls { grid-template-columns: 1fr; } }
</style>
