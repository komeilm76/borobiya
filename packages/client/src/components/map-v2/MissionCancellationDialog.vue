<template>
    <v-dialog :model-value="desk.cancellationOpen.value" max-width="510" scrollable :persistent="desk.cancelling.value"
      :close-on-back="false" data-v2-back="mission"
      @update:model-value="(visible: boolean) => { if (!visible) desk.dismissCancellation(); }">
      <v-card ref="card" rounded="xl" class="pa-2" dir="rtl" tabindex="-1">
        <v-card-title class="text-wrap">واقعاً قادر به ادامهٔ مأموریت نیستید؟</v-card-title>
        <v-card-text>
          <v-alert type="warning" variant="tonal" rounded="lg" class="mb-5">
            این اقدام را فقط در شرایط ضروری انجام دهید. پس از ثبت، مأموریت به مرکز امداد ارجاع می‌شود تا امدادگر جایگزین پیدا شود.
          </v-alert>
          <v-alert v-if="desk.missionChanged.value" type="warning" variant="tonal" role="alert" class="mb-4">
            مأموریت فعال تغییر کرده است. این تأیید برای مأموریت قبلی بود؛ فرم را ببندید و مأموریت فعلی را دوباره بررسی کنید.
          </v-alert>
          <v-progress-linear v-if="desk.reasonLoading.value && !desk.missionChanged.value" indeterminate color="primary" aria-label="دریافت دلایل لغو" class="mb-4" />
          <v-alert v-if="desk.cancellationError.value && !desk.missionChanged.value" type="error" variant="tonal" role="alert" class="mb-4">
            {{ desk.cancellationError.value }}
          </v-alert>
          <v-alert v-if="desk.cancellationNeedsRefresh.value && !desk.missionChanged.value" type="warning" variant="tonal" role="alert" class="mb-4">
            پیش از ثبت دوبارهٔ لغو، وضعیت مأموریت را از سرور بررسی کنید.
            <span v-if="desk.error.value">{{ desk.error.value }}</span>
            <v-btn size="small" variant="text" :loading="desk.loading.value" @click="desk.load()">تازه‌سازی وضعیت</v-btn>
          </v-alert>
          <v-btn v-if="desk.cancellationError.value && !desk.reasons.value.length && !desk.missionChanged.value" variant="tonal" color="primary"
            :disabled="desk.reasonLoading.value" @click="retryReasons">دریافت دوبارهٔ دلایل</v-btn>
          <v-radio-group v-if="desk.reasons.value.length && !desk.missionChanged.value" v-model="desk.reasonId.value" class="mission-cancel-reasons" label="دلیل ناتوانی در ادامه"
            :disabled="desk.cancelling.value" hide-details>
            <v-radio v-for="reason in desk.reasons.value" :key="reason.id" :label="reason.labelFa || reason.label" :value="reason.id" />
          </v-radio-group>
          <v-textarea v-if="!desk.missionChanged.value && desk.selectedReason.value?.requiresCustomText" v-model="desk.customReason.value"
            label="توضیح (۱۰ تا ۲۰۰ نویسه)" hint="دلیل «سایر» برای بررسی مدیر علامت‌گذاری می‌شود."
            persistent-hint counter="200" maxlength="200" variant="outlined" rows="2" :disabled="desk.cancelling.value" />
          <p class="mission-desk__limit">حداکثر ۳ لغو در هر ساعت؛ از استفادهٔ غیرضروری خودداری کنید.</p>
        </v-card-text>
        <v-card-actions class="mission-cancel-actions">
          <v-spacer />
          <v-btn variant="text" :disabled="desk.cancelling.value" @click="desk.dismissCancellation()">ادامهٔ مأموریت</v-btn>
          <v-btn color="error" variant="flat" rounded="lg" :loading="desk.cancelling.value"
            :disabled="!desk.canCancel.value" @click="desk.confirmCancellation()">ثبت ناتوانی و آگاه‌سازی مرکز</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
</template>
<script setup lang="ts">
import { nextTick, onScopeDispose, ref, watch } from "vue";
import type { useMissionDesk } from "@/composables/use-mission-desk";
const props = defineProps<{ desk: ReturnType<typeof useMissionDesk> }>();
const card = ref<{ $el: HTMLElement } | null>(null);
let disposed = false, focusEpoch = 0;
watch([props.desk.cancellationOpen, () => props.desk.activeMission.value?.id], () => { focusEpoch++; }, { flush: "sync" });
onScopeDispose(() => { disposed = true; focusEpoch++; });
async function retryReasons(): Promise<void> {
  const origin = document.activeElement, epoch = focusEpoch;
  const ownedFocus = !!origin && !!card.value?.$el.contains(origin);
  await props.desk.showCancellation(); await nextTick();
  if (!ownedFocus || disposed || epoch !== focusEpoch || !props.desk.cancellationOpen.value || props.desk.missionChanged.value ||
    props.desk.reasonLoading.value || document.activeElement !== origin && document.activeElement !== document.body) return;
  const root = card.value?.$el, overlay = root?.closest<HTMLElement>(".v-overlay--active");
  if (!root || !overlay) return;
  const level = Number(getComputedStyle(overlay).zIndex);
  if (Array.from(document.querySelectorAll<HTMLElement>(".v-overlay--active:not(.v-tooltip):not(.v-snackbar)"))
    .some(other => other !== overlay && Number(getComputedStyle(other).zIndex) >= level)) return;
  const input = root.querySelector<HTMLInputElement>('input[type="radio"]:not(:disabled)');
  if (input) input.focus({ preventScroll: true });
  else if (!origin?.isConnected) root.focus({ preventScroll: true });
}
</script>
<style scoped>
.mission-cancel-reasons :deep(.v-label) { opacity: 1; color: var(--bb-color-muted); }
.mission-cancel-actions { flex-wrap: wrap; gap: 8px; }
@media (max-width: 599px) { .mission-cancel-actions { flex-direction: column; align-items: stretch; } .mission-cancel-actions :deep(.v-spacer) { display: none; } .mission-cancel-actions :deep(.v-btn) { min-height: 44px; height: auto; } .mission-cancel-actions :deep(.v-btn__content) { white-space: normal; } }
</style>
