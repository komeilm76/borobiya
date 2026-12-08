<template>
  <section ref="root" class="mission-map-cards" dir="rtl" aria-label="پیشرفت مأموریت">
    <p v-if="desk.loading.value" role="status" class="mission-map-cards__notice">در حال تأیید وضعیت از سرور؛ تغییر مرحله متوقف است.</p>
    <v-alert v-if="desk.progressError.value || desk.error.value || desk.cancellationNeedsRefresh.value"
      type="warning" variant="tonal" rounded="lg" role="alert">
      {{ desk.progressError.value || desk.error.value || 'وضعیت درخواست لغو هنوز تأیید نشده است؛ پیش از ادامه دوباره بررسی کنید.' }}
      <v-btn variant="text" size="small" :loading="desk.loading.value" @click="desk.load()">تازه‌سازی وضعیت</v-btn>
    </v-alert>
    <p v-if="!teamSharing" class="mission-map-cards__notice mission-map-cards__notice--sharing" role="status">
      <v-icon icon="mdi-signal-off" size="18" aria-hidden="true" />
      اشتراک موقعیت مأموریت برقرار نیست؛ اتصال یا اجازهٔ GPS را بررسی کنید.
    </p>
    <div class="mission-desk__phase-summary">
      <div class="mission-desk__phase-heading">
        <div class="mission-desk__phase-copy">
          <strong>مراحل مأموریت</strong>
          <span role="status" aria-live="polite">{{ activeStep >= 0 ? `مرحلهٔ ${(activeStep + 1).toLocaleString('fa-IR')} از ${steps.length.toLocaleString('fa-IR')}` : 'در حال بررسی' }} · {{ currentStatusLabel }}</span>
        </div>
        <v-btn class="mission-map-cards__expand" variant="tonal" color="primary" size="small"
          :icon="expanded ? 'mdi-chevron-down' : 'mdi-chevron-up'"
          :aria-label="expanded ? 'جمع‌کردن فهرست مراحل' : 'نمایش همهٔ مراحل'"
          :title="expanded ? 'جمع‌کردن مراحل' : 'همهٔ مراحل'"
          aria-controls="mission-progress-steps" :aria-expanded="expanded" @click="expanded = !expanded" />
        <slot name="team" />
        <v-menu v-model="moreOpen" :close-on-back="!managedBack" :data-v2-back="managedBack ? 'mission' : undefined" location="top end" @after-leave="restoreMenuFocus">
          <template #activator="{ props }">
            <v-btn v-bind="props" class="mission-map-cards__more" variant="text" color="error" size="small" icon="mdi-dots-horizontal"
              aria-label="گزینه‌های بیشتر مأموریت" title="گزینه‌های بیشتر مأموریت"
              :disabled="!actionAvailable" />
          </template>
          <v-list class="mission-map-cards__actions" density="comfortable" rounded="lg">
            <v-list-item prepend-icon="mdi-alert-outline" title="قادر به ادامه نیستم"
              subtitle="ثبت دلیل و آگاه‌سازی مرکز امداد" :disabled="managedBack ? !actionAvailable : desk.progressing.value"
              @click="selectCancellation" />
          </v-list>
        </v-menu>
      </div>
      <span v-if="!expanded" class="mission-map-cards__track" aria-hidden="true"
        :style="{ '--mission-progress': `${steps.length ? (Math.max(0, activeStep + 1) / steps.length) * 100 : 0}%` }" />
      <ol v-show="expanded" id="mission-progress-steps" class="mission-desk__phase-steps" aria-label="پیشرفت مأموریت">
        <li v-for="(step, index) in steps" :key="step.status" class="mission-desk__phase-step"
          :class="{ 'mission-desk__phase-step--passed': index < activeStep, 'mission-desk__phase-step--current': index === activeStep }"
          :aria-current="index === activeStep ? 'step' : undefined">
          <span class="mission-desk__phase-marker" aria-hidden="true">
            <v-icon v-if="index < activeStep" icon="mdi-check" size="15" />
            <template v-else>{{ (index + 1).toLocaleString('fa-IR') }}</template>
          </span>
          <span class="mission-desk__phase-label">{{ step.label }}</span>
          <span v-if="index === activeStep" class="mission-desk__phase-now">اکنون</span>
        </li>
      </ol>
    </div>
    <div v-if="desk.nextStatus.value && !desk.terminalHold.value" class="mission-desk__next-step" aria-label="اقدام بعدی مأموریت">
      <span>اقدام بعدی · با تأیید شما</span>
      <v-btn color="primary" variant="flat" rounded="lg" :loading="desk.progressing.value"
        :disabled="!desk.canAdvance.value" @click="desk.advanceStatus()">{{ nextStatusLabel }}</v-btn>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useMissionActionsMenu } from "@/mission/use-actions-menu";
import type { useMissionDesk } from "@/composables/use-mission-desk";

const props = defineProps<{
  managedBack?: boolean;
  active?: boolean;
  desk: ReturnType<typeof useMissionDesk>;
  teamSharing: boolean;
  nextStatusLabel: string;
  currentStatusLabel: string;
  activeStep: number;
  steps: { status: string; label: string }[];
}>();
const root = ref<HTMLElement | null>(null);
const actionAvailable = computed(() => !props.desk.progressing.value && !props.desk.loading.value &&
  !props.desk.error.value && !props.desk.terminalHold.value && (!props.managedBack ||
    !!props.desk.activeMission.value && !props.desk.cancelling.value && !props.desk.cancellationOpen.value && props.active !== false));
const menu = useMissionActionsMenu({ managed: computed(() => !!props.managedBack), active: computed(() => props.active !== false),
  context: computed(() => props.desk.activeMission.value?.id ?? null), available: actionAvailable,
  focus: () => {
    const button = root.value?.querySelector<HTMLButtonElement>(".mission-map-cards__more");
    if (button?.isConnected && !button.disabled) button.focus({ preventScroll: true });
  }
});
const moreOpen = menu.open;
function restoreMenuFocus(): void {
  if (document.querySelector(".v-overlay--active:not(.v-tooltip):not(.v-snackbar)")) { menu.discardFocus(); return; }
  menu.afterLeave();
}
function selectCancellation(): void {
  if (props.managedBack) menu.select(() => { void props.desk.showCancellation(); });
  else void props.desk.showCancellation();
}
defineExpose({ dismiss: menu.dismiss });
const expanded = ref(false);
watch(() => props.desk.activeMission.value?.id, () => { expanded.value = false; moreOpen.value = false; });
</script>

<style scoped>
.mission-map-cards__actions :deep(.v-list-item-subtitle) { opacity: 1; color: var(--bb-color-muted); }
/* Search, Sharing and mission progress all use one translucent floating surface.
   Only the current step uses an inset; no stack of separately bordered cards. */
.mission-map-cards { display: grid; gap: .4rem; min-width: 0; padding: .6rem .7rem;
  border: 1px solid rgba(var(--v-theme-on-surface), .1); border-radius: var(--bb-radius-card, 24px);
  background: rgba(var(--v-theme-surface), .95); color: rgb(var(--v-theme-on-surface));
  box-shadow: var(--bb-shadow-overlay); backdrop-filter: blur(12px); }
.mission-desk__next-step { display: grid; gap: .35rem; min-width: 0;
  padding-top: .45rem; border-top: 1px solid var(--bb-color-outline); }
.mission-desk__next-step > span { color: rgb(var(--v-theme-primary)); font-size: var(--bb-rescue-font-caption); font-weight: var(--bb-rescue-weight-strong); }
.mission-desk__next-step :deep(.v-btn) { width: 100%; min-width: 0; min-height: 44px; height: auto; white-space: normal; }
.mission-desk__next-step :deep(.v-btn__content) { white-space: normal; text-align: center; }
.mission-map-cards__notice { margin: 0; font-size: .875rem; line-height: 1.5; color: rgb(var(--v-theme-on-surface)); }
.mission-map-cards__notice--sharing { display: flex; align-items: flex-start; gap: .4rem; padding: .35rem .5rem;
  border-inline-start: 3px solid rgb(var(--v-theme-warning)); background: var(--bb-color-inset); }
.mission-map-cards__notice--sharing > :deep(.v-icon) { flex: none; color: rgb(var(--v-theme-warning)); }
.mission-desk__phase-summary { min-width: 0; }
.mission-desk__phase-heading { display: flex; align-items: center; gap: .3rem; }
.mission-desk__phase-copy { display: grid; flex: 1 1 auto; min-width: 0; gap: 1px; }
.mission-desk__phase-heading strong { font-size: var(--bb-rescue-font-regular); line-height: var(--bb-rescue-leading-caption); }
.mission-desk__phase-heading span { color: var(--bb-color-muted); font-size: var(--bb-rescue-font-caption); font-weight: var(--bb-rescue-weight-medium); overflow-wrap: anywhere; }
/* At phone widths keep stage/status legible instead of squeezing it between
   four touch targets; team and route stay adjacent on the second row. */
@media (max-width: 420px) {
  .mission-desk__phase-heading { flex-wrap: wrap; }
  .mission-desk__phase-copy { flex-basis: calc(100% - 3.5rem); }
}
.mission-map-cards__expand { flex: none; min-width: 44px; min-height: 44px; }
.mission-map-cards__track { display: block; height: 4px; margin: .3rem 0 .15rem; border-radius: 999px;
  background: linear-gradient(to left, rgb(var(--v-theme-primary)) var(--mission-progress), var(--bb-color-inset) var(--mission-progress)); }
.mission-desk__phase-steps { display: grid; gap: 1px; min-width: 0; margin: .35rem 0 0; padding: 0; list-style: none; }
.mission-desk__phase-step { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto;
  align-items: center; gap: .35rem; min-width: 0; min-height: 29px; padding: 2px 4px;
  border-radius: 9px; color: var(--bb-color-muted); font-size: .875rem; line-height: 1.4; }
.mission-desk__phase-marker { display: grid; width: 21px; height: 21px; place-items: center;
  border-radius: 50%; color: var(--bb-color-muted); background: var(--bb-color-inset); font-size: var(--bb-rescue-font-tiny); font-weight: var(--bb-rescue-weight-strong); }
.mission-desk__phase-step--passed { color: rgb(var(--v-theme-primary)); font-weight: var(--bb-rescue-weight-medium); }
.mission-desk__phase-step--passed .mission-desk__phase-marker { color: rgb(var(--v-theme-on-primary)); background: rgb(var(--v-theme-primary)); }
.mission-desk__phase-step--current { color: rgb(var(--v-theme-on-surface)); background: var(--bb-color-inset); font-weight: var(--bb-rescue-weight-strong); }
.mission-desk__phase-step--current .mission-desk__phase-marker { color: rgb(var(--v-theme-primary)); box-shadow: inset 0 0 0 2px rgb(var(--v-theme-primary)); }
.mission-desk__phase-label { min-width: 0; overflow-wrap: anywhere; }
.mission-desk__phase-now { color: rgb(var(--v-theme-primary)); font-size: var(--bb-rescue-font-tiny); font-weight: var(--bb-rescue-weight-strong); }
.mission-map-cards__more { flex: none; min-width: 44px; min-height: 44px; }
@media (max-width: 599px) and (max-height: 560px) {
  /* Keep the manual, server-guarded action in reach while the single card
     scrolls. Stages come first, rather than hiding behind the button. */
  .mission-desk__next-step { position: sticky; bottom: 0; z-index: 1;
    padding-top: .25rem; background: rgb(var(--v-theme-surface)); }
  .mission-desk__phase-step { min-height: 25px; }
}
</style>
