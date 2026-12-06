<template>
  <v-bottom-sheet
    :model-value="modelValue"
    :close-on-back="!managedBack" :data-v2-back="managedBack ? 'sos' : undefined"
    inset
    scrollable
    max-width="740"
    :persistent="sos.submitting.value || cancellation.submitting.value || confirmNewRequestOpen"
    @update:model-value="onVisibility"
    @after-leave="emit('closed')"
  >
    <v-card rounded="t-xl" class="sos-sheet bb-motion-rise">
      <v-card-title class="sos-sheet__header">
        <div class="sos-sheet__title-group">
          <span class="sos-sheet__badge" aria-hidden="true">
            <v-icon icon="mdi-alarm-light" size="22" />
          </span>
          <div>
            <h2 class="sos-sheet__title">درخواست امداد فوری (SOS)</h2>
            <p class="sos-sheet__subtitle">موقعیت و شرح حادثه مستقیماً برای مرکز هماهنگی ارسال می‌شود.</p>
          </div>
        </div>
        <v-btn
          class="sos-sheet__close"
          icon
          variant="text"
          size="small"
          aria-label="بستن فرم امداد"
          :disabled="sos.submitting.value || cancellation.submitting.value"
          @click="close"
        >
          <v-icon icon="mdi-close" />
        </v-btn>
      </v-card-title>

      <v-divider />

      <v-card-text class="sos-sheet__body">
        <div v-if="cancellation.cancelled.value" id="sos-cancelled-result" tabindex="-1" class="sos-sheet__result" role="status" aria-live="polite">
          <v-alert type="info" variant="tonal" rounded="lg" class="mb-4">
            <strong>درخواست امداد شما لغو شد.</strong>
            <div class="mt-1 text-sm">پیشنهادهای در انتظار اعزام نیز بسته شدند.</div>
          </v-alert>
          <div class="flex flex-wrap justify-end gap-2">
            <v-btn variant="tonal" color="primary" rounded="lg" @click="startFresh">ثبت درخواست جدید</v-btn>
            <v-btn color="primary" variant="flat" rounded="lg" @click="close">بستن</v-btn>
          </div>
        </div>

        <div v-else-if="sos.createdRequestId.value && sos.submitting.value" class="sos-sheet__result" role="status" aria-live="polite">
          <v-alert type="info" variant="tonal" rounded="lg" class="mb-4">
            درخواست امداد شما ثبت شد (<code dir="ltr">{{ sos.createdRequestId.value }}</code>).
            تصویر در حال ارسال است؛ تا پایان ارسال صبر کنید.
          </v-alert>
          <v-progress-linear indeterminate color="primary" aria-label="در حال ارسال تصویر حادثه" />
        </div>

        <div v-else-if="sos.isCompleted.value" class="sos-sheet__result" role="status" aria-live="polite">
          <v-alert type="success" variant="tonal" rounded="lg" class="mb-4">
            <strong>درخواست امداد شما با موفقیت ثبت شد.</strong>
            <div class="mt-1 text-sm">
              شناسهٔ پیگیری:
              <code dir="ltr">{{ sos.createdRequestId.value }}</code>
              — وضعیت: <strong>{{ cancellation.blocked.value ? "وضعیت درخواست تغییر کرده است؛ دوباره بررسی کنید" : "در انتظار بررسی و اعزام امدادگر" }}</strong>
            </div>
            <div v-if="sos.photoUploadedUrl.value" class="mt-1 text-xs opacity-80">
              تصویر مستندات حادثه نیز ضمیمه شد.
            </div>
          </v-alert>
          <div class="flex flex-wrap justify-end gap-2">
            <v-btn id="sos-cancel-request-open" v-if="!cancellation.blocked.value" variant="text" color="error" rounded="lg" prepend-icon="mdi-close-circle-outline" @click="cancellation.show()">
              لغو این درخواست
            </v-btn>
            <v-btn variant="tonal" color="primary" rounded="lg" :to="{ path: '/_user/sos-history', query: { request: sos.createdRequestId.value } }" @click="close">
              پیگیری در سوابق
            </v-btn>
            <v-btn id="sos-new-request-open" variant="tonal" color="primary" rounded="lg" @click="requestFresh">
              ثبت درخواست جدید
            </v-btn>
            <v-btn color="primary" variant="flat" rounded="lg" @click="close">بستن</v-btn>
          </div>
        </div>

        <div v-else-if="sos.awaitingPhotoRetry.value" class="sos-sheet__result" role="alert">
          <v-alert type="warning" variant="tonal" rounded="lg" class="mb-4">
            <strong>درخواست امداد شما ثبت شد</strong>
            (<code dir="ltr">{{ sos.createdRequestId.value }}</code>)، اما ارسال تصویر کامل نشد.
            <div v-if="sos.submitError.value" class="mt-1 text-sm">{{ sos.submitError.value }}</div>
          </v-alert>
          <div class="flex flex-wrap justify-end gap-2">
            <v-btn id="sos-cancel-request-open" variant="text" color="error" rounded="lg" :disabled="sos.submitting.value" @click="cancellation.show()">
              لغو این درخواست
            </v-btn>
            <v-btn id="sos-new-request-open" variant="text" rounded="lg" :disabled="sos.submitting.value" @click="requestFresh">
              ثبت درخواست جدید
            </v-btn>
            <v-btn variant="tonal" color="primary" rounded="lg" :to="{ path: '/_user/sos-history', query: { request: sos.createdRequestId.value } }" @click="close">
              پیگیری در سوابق
            </v-btn>
            <v-btn variant="tonal" rounded="lg" :disabled="sos.submitting.value" @click="sos.clearPhoto()">
              ادامه بدون تصویر
            </v-btn>
            <v-btn
              color="error"
              variant="flat"
              rounded="lg"
              :loading="sos.submitting.value"
              @click="sos.retryPhotoUpload()"
            >
              تلاش دوباره برای ارسال تصویر
            </v-btn>
          </div>
        </div>

        <form v-else id="sos-request-form" ref="formElement" class="sos-sheet__form" @submit.prevent="submitFromSheet">
          <div v-if="sos.issues.value.length" id="sos-readiness" class="sos-sheet__readiness"
            :role="showValidation ? 'alert' : undefined">
            <strong>برای ارسال، این موارد را کامل کنید:</strong>
            <ul><li v-for="issue in sos.issues.value" :key="issue.field">{{ sosIssueMessage(issue.code) }}</li></ul>
            <small>درخواست تا تکمیل موارد بالا ارسال نمی‌شود؛ برای دیدن خطاهای هر فیلد می‌توانید ارسال را بزنید.</small>
          </div>
          <p v-else-if="pickerMode === 'center' && !centerConfirmed" id="sos-readiness" class="sos-sheet__readiness" role="status">
            موقعیت قبلی حفظ شده است، اما محل زیر پین هنوز تأیید نشده؛ پیش از ارسال آن را تأیید کنید یا به روش لمس برگردید.
          </p>
          <p v-else id="sos-readiness" class="sos-sheet__ready">اطلاعات لازم کامل است؛ موقعیت و شرح حادثه را پیش از ارسال بررسی کنید.</p>
          <v-alert
            v-if="sos.submitError.value"
            type="error"
            variant="tonal"
            rounded="lg"
            role="alert"
            class="mb-4"
          >
            {{ sos.submitError.value }}
          </v-alert>

          <fieldset class="sos-sheet__section sos-sheet__severity-fieldset" :disabled="sos.submitting.value">
            <legend class="sos-sheet__label">شدت حادثه</legend>
            <div class="sos-sheet__severities">
              <label
                v-for="option in severityOptions"
                :key="option.value"
                class="sos-severity-card"
                :class="{ 'is-selected': sos.severity.value === option.value }"
                :style="sos.severity.value === option.value ? { borderColor: option.hex } : undefined"
              >
                <input class="sr-only" type="radio" name="sos-severity" :value="option.value"
                  :checked="sos.severity.value === option.value"
                  @change="sos.severity.value = option.value" />
                <span class="sos-severity-dot" :style="{ backgroundColor: option.hex }" aria-hidden="true" />
                <span class="sos-severity-title">{{ option.label }}</span>
                <small class="sos-severity-hint">{{ option.hint }}</small>
              </label>
            </div>
          </fieldset>

          <div class="sos-sheet__section">
            <div class="flex items-center justify-between gap-2">
              <label class="sos-sheet__label">نوع حادثه</label>
              <v-btn
                v-if="sos.catalogError.value"
                variant="text"
                size="x-small"
                color="primary"
                :loading="sos.loadingCatalog.value"
                data-test="sos-catalog-retry"
                @click="sos.loadCatalog()"
              >
                بارگذاری دوباره
              </v-btn>
            </div>

            <v-alert
              v-if="sos.catalogError.value"
              type="warning"
              variant="tonal"
              density="compact"
              rounded="lg"
              class="mb-2"
            >
              {{ sos.catalogError.value }}
            </v-alert>
            <v-alert
              v-else-if="!sos.loadingCatalog.value && sos.incidentTypes.value.length === 0"
              type="info"
              variant="tonal"
              density="compact"
              rounded="lg"
              class="mb-2"
            >
              هنوز نوع حادثه‌ای توسط مدیر سامانه ثبت نشده است.
            </v-alert>

            <v-select
              v-model="sos.incidentTypeId.value" v-model:menu="incidentMenuOpen"
              :menu-props="incidentMenuProps"
              :items="sos.incidentTypes.value"
              item-title="name"
              item-value="id"
              label="انتخاب نوع حادثه"
              variant="outlined"
              density="comfortable"
              rounded="lg"
              hide-details="auto"
              :error-messages="showValidation && incidentTypeIssue ? [sosIssueMessage(incidentTypeIssue.code)] : []"
              :loading="sos.loadingCatalog.value"
              :disabled="sos.submitting.value || sos.incidentTypes.value.length === 0"
              data-test="sos-incident-type"
            />
            <p class="sos-sheet__help">یک نوع متناسب با حادثه انتخاب کنید؛ اگر فهرست خالی یا ناموفق است، بارگذاری دوباره را امتحان کنید.</p>
          </div>

          <div class="sos-sheet__section">
            <v-textarea
              v-model="sos.description.value"
              label="شرح وضعیت و نیاز امدادی (۱۰ تا ۵۰۰ نویسه)"
              placeholder="نوع آسیب، تعداد افراد، نشانه‌های محیطی یا وضعیت دسترسی را بنویسید…"
              variant="outlined"
              density="comfortable"
              rounded="lg"
              rows="3"
              auto-grow
              counter="500"
              :maxlength="maxDescriptionLength"
              :error-messages="showValidation && descriptionIssue ? [sosIssueMessage(descriptionIssue.code)] : []"
              :disabled="sos.submitting.value"
              data-test="sos-description"
            />
            <p class="sos-sheet__help">حداقل ۱۰ نویسه دربارهٔ وضعیت، افراد و راه دسترسی بنویسید.</p>
          </div>

          <div class="sos-sheet__section">
            <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span class="sos-sheet__label mb-0">موقعیت حادثه (GPS یا انتخاب روی نقشه)</span>
              <v-btn
                size="small"
                variant="tonal"
                color="primary"
                rounded="lg"
                prepend-icon="mdi-crosshairs-gps"
                :loading="sos.locating.value"
                :disabled="sos.submitting.value"
                aria-describedby="sos-location-help"
                data-test="sos-gps-btn"
                @click="setPickerMode('direct'); sos.requestGpsLocation()"
              >
                دریافت موقعیت فعلی (GPS)
              </v-btn>
            </div>

            <p v-if="sos.locationHint.value" id="sos-location-hint" class="sos-sheet__help sos-sheet__location-hint mb-2" role="status">
              {{ sos.locationHint.value }}
            </p>
            <p v-else-if="showValidation && locationIssue" id="sos-location-hint" class="sos-sheet__help mb-2 text-error" role="alert">
              {{ sosIssueMessage(locationIssue.code) }}
            </p>
            <p v-else-if="sos.location.value" class="mb-2 text-xs opacity-80" role="status">
              <template v-if="pickerMode === 'center' && !centerConfirmed">موقعیت قبلی (هنوز محل زیر پین نیست):
                <bdi dir="ltr">{{ sos.location.value.lat }}, {{ sos.location.value.lon }}</bdi>
              </template>
              <template v-else-if="sos.location.value.isManual">
                موقعیت دستی انتخاب شد:
                <bdi dir="ltr">{{ sos.location.value.lat }}, {{ sos.location.value.lon }}</bdi>
              </template>
              <template v-else>
                موقعیت خودکار GPS ثبت شد:
                <bdi dir="ltr">{{ sos.location.value.lat }}, {{ sos.location.value.lon }}</bdi>
                <span v-if="sos.location.value.accuracy !== undefined">
                  (دقت تقریبی ±{{ sos.location.value.accuracy }} متر)
                </span>
              </template>
            </p>

            <MapPointPickerControls class="sos-sheet__picker" place="محل حادثه" :mode="pickerMode"
              :preview="centerPreview" :confirmed="centerConfirmed" :error="centerPickerError"
              direct-label="لمس نقشه" direct-hint="برای ثبت محل، نقطهٔ حادثه را روی نقشه لمس کنید؛ پین را هم می‌توانید جابه‌جا کنید."
              center-id="sos-pick-center" confirm-id="sos-center-confirm"
              :disabled="sos.submitting.value"
              @mode="setPickerMode" @confirm="confirmCenterLocation">
              <template #map>
                <div ref="pickerMapWrap" class="sos-sheet__map-wrap" :class="{
                  'pointer-events-none': sos.submitting.value,
                  'sos-sheet__map-wrap--direct-pin': pickerMode === 'direct' && !!directPinPixel
                }">
                  <MapCanvas
                    :style-url="mapStyleUrl"
                    :constrain-bounds="false"
                    :aria-label="pickerMode === 'center' ? 'نقشهٔ محل حادثه؛ نقشه را زیر پین ثابت جابه‌جا کنید و سپس تأیید کنید' : 'نقشهٔ انتخاب محل حادثه؛ برای تعیین دستی نقطه روی نقشه ضربه بزنید'"
                    @ready="onPickerMapReady"
                  />
                  <MapCenterPin v-if="pickerMode === 'center' || (pickerMode === 'direct' && !!directPinPixel)"
                    :marker-class="mapInstance ? markerConstructor : null"
                    :position="pickerMode === 'direct' ? directPinPixel : null" :moving="pickerMapMoving" />
                </div>
              </template>
            </MapPointPickerControls>
            <p id="sos-location-help" class="sos-sheet__help mt-2">
              موقعیت برای ارسال لازم است. می‌توانید از GPS، نقشه یا کادرهای مختصات زیر استفاده کنید.
              در روش پین ثابت، حرکت نقشه به‌تنهایی محل حادثه را ثبت نمی‌کند.
            </p>

            <div class="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <v-text-field
                :model-value="sos.latInput.value"
                label="عرض جغرافیایی (lat)"
                dir="ltr"
                density="compact"
                variant="outlined"
                rounded="lg"
                hide-details
                :disabled="sos.submitting.value"
                @update:model-value="onLatTyped"
              />
              <v-text-field
                :model-value="sos.lonInput.value"
                label="طول جغرافیایی (lon)"
                dir="ltr"
                density="compact"
                variant="outlined"
                rounded="lg"
                hide-details
                :disabled="sos.submitting.value"
                @update:model-value="onLonTyped"
              />
            </div>
          </div>

          <div class="sos-sheet__section">
            <label class="sos-sheet__label">تصویر صحنهٔ حادثه (اختیاری — حداکثر ۵ مگابایت)</label>
            <input
              ref="cameraInput"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              class="hidden"
              @change="onFilePicked"
            />
            <input
              ref="galleryInput"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              class="hidden"
              @change="onFilePicked"
            />
            <div class="flex flex-wrap items-center gap-2">
              <v-btn
                size="small"
                variant="tonal"
                rounded="lg"
                prepend-icon="mdi-camera-outline"
                :disabled="sos.submitting.value"
                @click="cameraInput?.click()"
              >
                ثبت با دوربین
              </v-btn>
              <v-btn
                size="small"
                variant="tonal"
                rounded="lg"
                prepend-icon="mdi-image-outline"
                :disabled="sos.submitting.value"
                @click="galleryInput?.click()"
              >
                انتخاب از گالری
              </v-btn>
              <v-chip
                v-if="sos.photoFile.value"
                closable
                :disabled="sos.submitting.value"
                size="small"
                color="primary"
                variant="tonal"
                @click:close="sos.clearPhoto()"
              >
                {{ sos.photoFile.value.name || "تصویر ضمیمه‌شده" }}
              </v-chip>
            </div>
            <p v-if="sos.photoError.value" class="mt-1 text-xs text-error" role="alert">
              {{ sos.photoError.value }}
            </p>
          </div>
        </form>
      </v-card-text>

      <v-divider v-if="!sos.createdRequestId.value && !sos.isCompleted.value && !sos.awaitingPhotoRetry.value && !cancellation.cancelled.value" />

      <v-card-actions
        v-if="!sos.createdRequestId.value && !sos.isCompleted.value && !sos.awaitingPhotoRetry.value && !cancellation.cancelled.value"
        class="sos-sheet__actions"
      >
        <v-btn variant="text" rounded="lg" :disabled="sos.submitting.value" @click="close">
          انصراف
        </v-btn>
        <v-spacer />
        <v-btn
          color="error"
          variant="flat"
          size="large"
          rounded="lg"
          prepend-icon="mdi-send-circle-outline"
          type="button"
          aria-describedby="sos-readiness"
          :loading="sos.submitting.value"
          :disabled="sos.submitting.value"
          data-test="sos-submit"
          @click="submitFromSheet"
        >
          ارسال درخواست امداد فوری
        </v-btn>
      </v-card-actions>
    </v-card>
    <SosCancellationDialog :managed-back="managedBack" :cancellation="cancellation" @after-leave="restoreCancellationFocus" />
    <v-dialog :close-on-back="!managedBack" :data-v2-back="managedBack ? 'sos' : undefined" v-model="confirmNewRequestOpen" max-width="30rem" scrollable
      aria-labelledby="sos-new-request-title" aria-describedby="sos-new-request-description"
      @after-enter="focusNewRequestCancel" @after-leave="restoreNewRequestFocus">
      <v-card class="sos-sheet__new-confirm" rounded="xl" dir="rtl">
        <v-card-title id="sos-new-request-title">درخواست امداد دیگری ثبت شود؟</v-card-title>
        <v-card-text id="sos-new-request-description">
          درخواست <code dir="ltr">{{ sos.createdRequestId.value }}</code> همچنان ثبت‌شده باقی می‌ماند و خودکار لغو نمی‌شود.
          <p v-if="sos.awaitingPhotoRetry.value" class="mt-2">تصویر این درخواست هنوز ارسال نشده است. اگر ادامه دهید، امکان تلاش دوباره برای همین تصویر در این فرم از دست می‌رود.</p>
          <p class="mt-2">برای پیگیری یا لغو درخواست قبلی، به سوابق درخواست‌ها بروید.</p>
        </v-card-text>
        <v-card-actions>
          <v-btn id="sos-new-request-cancel" variant="tonal" color="primary" rounded="lg" @click="confirmNewRequestOpen = false">بازگشت به درخواست فعلی</v-btn>
          <v-btn color="error" variant="flat" rounded="lg" @click="confirmFresh">شروع درخواست جدید</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-bottom-sheet>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import type { Map as MapLibreMap, MapMouseEvent, Marker } from "maplibre-gl";
import MapCanvas from "@/components/map/MapCanvas.vue";
import MapCenterPin from "@/components/map/MapCenterPin.vue";
import MapPointPickerControls from "@/components/map/MapPointPickerControls.vue";
import { centerPinPoint, globalPickMode, type MapPickMode, type PickedMapPoint } from "@/map/center-pin";
import { MAP_SELECTION_PIN_COLOR, selectionPinPixel } from "@/map/selection-pin";
import { mapStyleForTheme } from "@/components/map/map-canvas-options";
import { useSosRequest } from "@/composables/use-sos-request";
import { useSosCancellation } from "@/composables/use-sos-cancellation";
import SosCancellationDialog from "@/components/sos/SosCancellationDialog.vue";
import { SOS_DESCRIPTION_MAX_LENGTH, SOS_SEVERITY_OPTIONS, shouldConfirmNewSos, shouldResetSosOnClose, sosIssueMessage } from "@/sos/sos-form";
import { useAuthStore } from "@/stores/auth";
import { useThemeStore } from "@/stores/theme";

const props = defineProps<{ managedBack?: boolean; modelValue: boolean }>();
const emit = defineEmits<{
  (event: "update:modelValue", value: boolean): void;
  (event: "closed"): void;
}>();

const auth = useAuthStore();
const theme = useThemeStore();

const sos = useSosRequest({
  ownerId: computed(() => auth.user?.id ?? null),
  accessToken: computed(() => auth.accessToken),
  ensureSession: () => auth.ensureSession()
});

const cancellation = useSosCancellation(computed(() => auth.accessToken), sos.createdRequestId, computed(() => auth.user?.id ?? null));

const incidentMenuOpen = ref(false);
// Keep the typed Vuetify props and fallthrough data attributes in one stable object.
const incidentMenuProps = computed(() => props.managedBack ? {
  closeOnBack: false, "data-v2-back": "sos", "data-v2-surface": "incident", onAfterLeave: restoreIncidentFocus
} : undefined);
function restoreIncidentFocus(): void {
  if (props.managedBack && props.modelValue && !incidentMenuOpen.value && !sos.submitting.value && !cancellation.open.value && !confirmNewRequestOpen.value)
    formElement.value?.querySelector<HTMLInputElement>('[data-test="sos-incident-type"] input')?.focus({ preventScroll: true });
}
watch([() => props.modelValue, sos.submitting, sos.createdRequestId], ([open, submitting, created]) => {
  if (!open || submitting || created) incidentMenuOpen.value = false;
}, { flush: "sync" });
const severityOptions = SOS_SEVERITY_OPTIONS;
const maxDescriptionLength = SOS_DESCRIPTION_MAX_LENGTH;
const mapStyleUrl = computed(() => mapStyleForTheme(theme.isDark));
const showValidation = ref(false);
const formElement = ref<HTMLFormElement | null>(null);
const incidentTypeIssue = computed(() => sos.issues.value.find(issue => issue.field === "incidentTypeId"));
const descriptionIssue = computed(() => sos.issues.value.find(issue => issue.field === "description"));
const locationIssue = computed(() => sos.issues.value.find(issue => issue.field === "location"));

function submitFromSheet(): void {
  if (sos.submitting.value || sos.createdRequestId.value) return;
  showValidation.value = true;
  if (sos.issues.value.length) {
    // Do not create a partial emergency request. Make the first missing input actionable.
    const first = sos.issues.value[0]!.field;
    if (first === "location" && pickerMode.value === "center")
      centerPickerError.value = "محل زیر پین را تأیید کنید یا از موقعیت GPS استفاده کنید.";
    const selector = first === "incidentTypeId"
      ? sos.catalogError.value ? '[data-test="sos-catalog-retry"]' : '[data-test="sos-incident-type"] input'
      : first === "description" ? '[data-test="sos-description"] textarea'
      : first === "location" ? pickerMode.value === "center"
        ? centerPreview.value ? '#sos-center-confirm' : '#sos-pick-center'
        : '[data-test="sos-gps-btn"]' : null;
    if (first === "location" && pickerMode.value === "center" && !centerPreview.value) focusCenterPickerMap();
    else if (selector) formElement.value?.querySelector<HTMLElement>(selector)?.focus();
    return;
  }
  // A prior GPS/tap location is not the draft under a moved center pin.
  if (pickerMode.value === "center" && !centerConfirmed.value) {
    centerPickerError.value = "ابتدا محل زیر پین را تأیید کنید یا به حالت لمس نقشه برگردید.";
    if (centerPreview.value) formElement.value?.querySelector<HTMLElement>("#sos-center-confirm")?.focus();
    else focusCenterPickerMap();
    return;
  }
  void sos.submit();
}

const cameraInput = ref<HTMLInputElement | null>(null);
const galleryInput = ref<HTMLInputElement | null>(null);

const mapInstance = shallowRef<MapLibreMap | null>(null);
const pickerMapMoving = ref(false);
const pickerMapWrap = ref<HTMLElement | null>(null);
const pinMarker = shallowRef<Marker | null>(null);
const directPinPixel = ref<{ x: number; y: number } | null>(null);
let directPinFrame: number | null = null;

function updateDirectPinPixel(): void {
  directPinFrame = null;
  const marker = pinMarker.value?.getElement();
  const wrap = pickerMapWrap.value;
  if (pickerMode.value !== "direct" || !marker || !wrap) { directPinPixel.value = null; return; }
  // Follow MapLibre's actual marker element, including its wrapped-world copy,
  // projection and keyboard/drag position. Rects share a CSS transform if the
  // bottom sheet animates; convert screen pixels back to local map CSS pixels.
  directPinPixel.value = selectionPinPixel(marker.getBoundingClientRect(), wrap.getBoundingClientRect(), wrap);
}
function queueDirectPinPixel(): void {
  if (directPinFrame === null) directPinFrame = requestAnimationFrame(updateDirectPinPixel);
}
function clearDirectPinFrame(): void {
  if (directPinFrame !== null) cancelAnimationFrame(directPinFrame);
  directPinFrame = null;
  directPinPixel.value = null;
}
const pickerMode = globalPickMode;
const centerPreview = ref<PickedMapPoint | null>(null);
const centerConfirmed = ref(false);
const centerPickerError = ref<string | null>(null);
function focusCenterPickerMap(): void {
  const canvas = mapInstance.value?.getCanvas();
  if (canvas) {
    canvas.scrollIntoView({ block: "center" });
    canvas.focus({ preventScroll: true });
  } else formElement.value?.querySelector<HTMLElement>("#sos-pick-center")?.focus();
}
let markerConstructor: typeof Marker | null = null;
let detachPickerEvents: (() => void) | null = null;

function setPickerMode(mode: MapPickMode): void {
  if (sos.submitting.value || pickerMode.value === mode) return;
  pickerMode.value = mode;
  centerConfirmed.value = false;
  centerPickerError.value = null;
  centerPreview.value = mode === "center" ? centerPinPoint(mapInstance.value) : null;
  syncPinMarker(false); // A mode switch must not pull the map away from the point being inspected.
}
function confirmCenterLocation(): void {
  if (pickerMode.value !== "center" || sos.submitting.value) return;
  const point = centerPinPoint(mapInstance.value);
  if (!point || !sos.setManualLocation(point.lat, point.lon)) {
    centerConfirmed.value = false;
    centerPickerError.value = "محل زیر پین معتبر نیست؛ نقشه را متوقف کنید و دوباره تلاش کنید.";
    return;
  }
  centerPreview.value = point;
  centerConfirmed.value = true;
  centerPickerError.value = null;
}

function syncPinMarker(recenter = true): void {
  const map = mapInstance.value;
  const MarkerClass = markerConstructor;
  const current = sos.location.value;
  if (!map || !MarkerClass || !current || pickerMode.value === "center") {
    pinMarker.value?.remove();
    pinMarker.value = null;
    clearDirectPinFrame();
    return;
  }

  if (!pinMarker.value) {
    // Preserve MapLibre's native pointer and arrow-key dragging, but paint its
    // SVG in the same untransformed overlay used by the fixed pin. MapLibre's
    // composited marker layer can slightly blur the native SVG on some screens.
    const marker = new MarkerClass({ color: MAP_SELECTION_PIN_COLOR, draggable: true, className: "sos-selection-marker" })
      .setLngLat([current.lon, current.lat])
      .addTo(map);
    marker.getElement().setAttribute("aria-label", "موقعیت انتخاب‌شدهٔ حادثه؛ برای جابه‌جایی، پین را بکشید یا از کلیدهای جهت‌دار استفاده کنید");
    marker.on("drag", queueDirectPinPixel);
    marker.on("dragend", () => {
      const point = marker.getLngLat();
      sos.setManualLocation(point.lat, point.lng);
      queueDirectPinPixel();
    });
    pinMarker.value = marker;
  } else {
    pinMarker.value.setLngLat([current.lon, current.lat]);
  }
  queueDirectPinPixel();
  if (recenter) map.easeTo({
    center: [current.lon, current.lat],
    zoom: Math.max(map.getZoom(), 14),
    duration: 250
  });
}

function onPickerMapReady(map: MapLibreMap, MarkerClass: typeof Marker): void {
  detachPickerEvents?.();
  markerConstructor = MarkerClass;
  mapInstance.value = map;
  pickerMapMoving.value = map.isMoving();
  const onClick = (event: MapMouseEvent) => {
    if (pickerMode.value === "direct" && !sos.submitting.value)
      sos.setManualLocation(event.lngLat.lat, event.lngLat.lng);
  };
  const onMoveStart = () => {
    if (mapInstance.value !== map) return;
    pickerMapMoving.value = true;
    if (pickerMode.value !== "center") return;
    centerConfirmed.value = false;
    centerPreview.value = null;
  };
  const onMoveEnd = () => {
    if (mapInstance.value !== map) return;
    pickerMapMoving.value = false;
    if (pickerMode.value === "center") centerPreview.value = centerPinPoint(map);
    else queueDirectPinPixel();
  };
  map.on("click", onClick);
  map.on("movestart", onMoveStart);
  map.on("move", queueDirectPinPixel);
  map.on("moveend", onMoveEnd);
  map.on("resize", queueDirectPinPixel);
  detachPickerEvents = () => {
    map.off("click", onClick);
    map.off("movestart", onMoveStart);
    map.off("move", queueDirectPinPixel);
    map.off("moveend", onMoveEnd);
    map.off("resize", queueDirectPinPixel);
    clearDirectPinFrame();
  };
  centerPreview.value = pickerMode.value === "center" ? centerPinPoint(map) : null;
  syncPinMarker();
}

function onLatTyped(value: unknown): void {
  sos.setCoordinateInputs(typeof value === "string" ? value : "", sos.lonInput.value);
  setPickerMode("direct");
}

function onLonTyped(value: unknown): void {
  sos.setCoordinateInputs(sos.latInput.value, typeof value === "string" ? value : "");
  setPickerMode("direct");
}

function onFilePicked(event: Event): void {
  const input = event.target as HTMLInputElement | null;
  const file = input?.files?.[0] ?? null;
  sos.selectPhoto(file);
  if (input) input.value = "";
}

const confirmNewRequestOpen = ref(false);
let newRequestConfirmed = false;
function requestFresh(): void {
  if (sos.submitting.value || cancellation.submitting.value) return;
  if (shouldConfirmNewSos({ createdRequestId: sos.createdRequestId.value, cancelled: cancellation.cancelled.value })) {
    confirmNewRequestOpen.value = true;
    return;
  }
  startFresh();
}
function confirmFresh(): void {
  if (!confirmNewRequestOpen.value || !sos.createdRequestId.value || sos.submitting.value || cancellation.submitting.value) return;
  newRequestConfirmed = true;
  confirmNewRequestOpen.value = false;
  startFresh();
}
function restoreCancellationFocus(): void {
  if (!props.managedBack || !props.modelValue || cancellation.open.value || confirmNewRequestOpen.value) return;
  (document.getElementById("sos-cancel-request-open") ?? document.getElementById("sos-cancelled-result") ??
    document.getElementById("sos-new-request-open"))?.focus({ preventScroll: true });
}
function focusNewRequestCancel(): void { document.getElementById("sos-new-request-cancel")?.focus(); }
function restoreNewRequestFocus(): void {
  if (!props.modelValue) return;
  if (newRequestConfirmed) {
    newRequestConfirmed = false;
    formElement.value?.querySelector<HTMLElement>('input[name="sos-severity"]')?.focus();
  } else document.getElementById("sos-new-request-open")?.focus();
}
function startFresh(): void {
  if (sos.submitting.value || cancellation.submitting.value) return;
  showValidation.value = false;
  cancellation.reset();
  sos.reset();
  setPickerMode("direct");
  sos.prepareForOpen();
}

function onVisibility(next: boolean): void {
  if (!next && (sos.submitting.value || cancellation.submitting.value || confirmNewRequestOpen.value)) return;
  emit("update:modelValue", next);
}

/** App/V2 adapter: nested consent first, never abort an in-flight server write. */
function dismiss(): boolean {
  if (!props.modelValue) return false;
  if (sos.submitting.value || cancellation.submitting.value) return true;
  if (incidentMenuOpen.value) { incidentMenuOpen.value = false; return true; }
  if (confirmNewRequestOpen.value) { confirmNewRequestOpen.value = false; return true; }
  if (cancellation.open.value) { cancellation.dismiss(); return true; }
  close(); return true;
}
defineExpose({ dismiss });
function close(): void {
  if (sos.submitting.value || cancellation.submitting.value) return;
  cancellation.dismiss();
  emit("update:modelValue", false);
}

watch(
  () => sos.location.value,
  () => {
    syncPinMarker();
  }
);

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      sos.prepareForOpen();
      return;
    }
    if (cancellation.submitting.value) return;
    confirmNewRequestOpen.value = false;
    newRequestConfirmed = false;
    showValidation.value = false;
    cancellation.dismiss();
    detachPickerEvents?.();
    detachPickerEvents = null;
    centerPreview.value = null;
    centerConfirmed.value = false;
    centerPickerError.value = null;
    pinMarker.value?.remove();
    pinMarker.value = null;
    pickerMapMoving.value = false;
    mapInstance.value = null;
    markerConstructor = null;
    if (shouldResetSosOnClose({
      createdRequestId: sos.createdRequestId.value,
      isCompleted: sos.isCompleted.value,
      cancelled: cancellation.cancelled.value
    })) {
      sos.reset();
      cancellation.reset();
    }
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  detachPickerEvents?.();
  pinMarker.value?.remove();
  pinMarker.value = null;
  pickerMapMoving.value = false;
  mapInstance.value = null;
  markerConstructor = null;
});
</script>

<style scoped>
.sos-sheet__header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  gap: 0.75rem;
  padding: 1rem 1.25rem;
  white-space: normal;
}

.sos-sheet__title-group {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 0.75rem;
}

.sos-sheet__title-group > div { min-width: 0; }

.sos-sheet__close {
  align-self: start;
  min-width: 44px;
  min-height: 44px;
}

.sos-sheet__badge {
  display: grid;
  place-items: center;
  width: 2.6rem;
  height: 2.6rem;
  border-radius: 0.9rem;
  background: var(--bb-rescue-sosBadgeFill);
  color: var(--bb-rescue-sosBadgeInk);
  flex-shrink: 0;
}

.sos-sheet__title {
  margin: 0;
  font-size: var(--bb-rescue-font-sosTitle);
  font-weight: var(--bb-rescue-weight-strong);
  white-space: normal;
  overflow-wrap: anywhere;
}

.sos-sheet__subtitle {
  margin: 0.1rem 0 0;
  font-size: var(--bb-rescue-font-tiny);
  white-space: normal;
  overflow-wrap: anywhere;
  opacity: 0.74;
}

.sos-sheet__body {
  max-height: min(74vh, 42rem);
  padding: 1.25rem;
}

.sos-sheet__readiness, .sos-sheet__ready { margin: 0 0 1rem; padding: .7rem .85rem; border-radius: 12px;
  font-size: .86rem; line-height: var(--bb-rescue-leading-notice); }
.sos-sheet__readiness { border: 1px solid var(--bb-rescue-sosReadinessEdge);
  background: var(--bb-rescue-sosReadinessFill); color: rgb(var(--v-theme-on-surface)); }
.sos-sheet__readiness ul { margin: .3rem 0; padding-inline-start: 1.2rem; }
.sos-sheet__readiness small { font-size: var(--bb-rescue-font-caption); }
.sos-sheet__ready { border: 1px solid var(--bb-rescue-sosReadyEdge);
  background: var(--bb-rescue-sosReadyFill); color: rgb(var(--v-theme-on-surface)); }
.sos-sheet__location-hint { color: var(--bb-color-muted); }
.sos-sheet__help { margin: .3rem 0 0; font-size: var(--bb-rescue-font-supporting); line-height: var(--bb-rescue-leading-notice); }
.sos-sheet__section + .sos-sheet__section {
  margin-top: 1.15rem;
}

.sos-sheet__label {
  display: block;
  margin-bottom: 0.45rem;
  font-size: 0.84rem;
  font-weight: var(--bb-rescue-weight-strong);
}

.sos-sheet__severity-fieldset {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.sos-sheet__severities {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.6rem;
}

.sos-severity-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.2rem;
  padding: 0.7rem 0.8rem;
  border: 1.5px solid var(--bb-rescue-sosSeverityEdge);
  border-radius: var(--bb-radius-nested, 16px);
  background: transparent;
  text-align: start;
  cursor: pointer;
}

.sos-severity-card:focus-within {
  outline: 3px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}

.sos-sheet__severity-fieldset:disabled .sos-severity-card {
  cursor: not-allowed;
  opacity: 0.6;
}

.sos-severity-card.is-selected {
  background: var(--bb-rescue-sosSelectedFill);
}

.sos-severity-dot {
  width: 0.65rem;
  height: 0.65rem;
  border-radius: 999px;
}

.sos-severity-title {
  font-size: var(--bb-rescue-font-body);
  font-weight: var(--bb-rescue-weight-strong);
}

.sos-severity-hint {
  font-size: var(--bb-rescue-font-caption);
  opacity: 0.75;
  line-height: var(--bb-rescue-leading-caption);
}

.sos-sheet__picker { margin-top: .65rem; }
.sos-sheet__map-wrap {
  position: relative;
  margin-top: .65rem;
  height: clamp(16rem, 38dvh, 20rem);
  border-radius: var(--bb-radius-nested, 16px);
  overflow: hidden;
  border: 1px solid var(--bb-rescue-sosMapEdge);
}

.sos-sheet__map-wrap :deep(.map-canvas) {
  min-height: 0;
  height: 100%;
}

.sos-sheet__actions {
  padding: 0.85rem 1.25rem;
}
.sos-sheet__new-confirm { max-height: min(85dvh, 34rem); overflow: hidden; }
.sos-sheet__new-confirm :deep(.v-card-title) { white-space: normal; overflow-wrap: anywhere; }
.sos-sheet__new-confirm :deep(.v-card-text) { overflow-y: auto; line-height: 1.7; }
.sos-sheet__new-confirm :deep(.v-card-actions) { flex-wrap: wrap; gap: .5rem; padding: .75rem; }
.sos-sheet__new-confirm :deep(.v-card-actions .v-btn) { min-height: 44px; height: auto; }
.sos-sheet__new-confirm :deep(.v-card-actions .v-btn__content) { white-space: normal; text-align: center; }

/* Vuetify actions are a non-wrapping row with non-shrinking buttons. The
 * inset sheet narrows to 70% at 600px, so include small tablets as well as
 * phones or the emergency submit can be clipped inside the card. */
@media (max-width: 700px) {
  .sos-sheet__actions { flex-wrap: wrap; }
  .sos-sheet__actions :deep(.v-spacer) { display: none; }
  .sos-sheet__actions :deep(.v-btn) { flex: 1 1 100%; min-width: 0; min-height: 44px; height: auto; }
  .sos-sheet__actions :deep(.v-btn__content) { white-space: normal; text-align: center; }
}

@media (max-width: 600px) {
  .sos-sheet__severities {
    grid-template-columns: 1fr;
  }
  .sos-sheet__new-confirm :deep(.v-card-actions .v-btn) { flex: 1 1 100%; min-width: 0; }
}

:global(:root.dark .sos-sheet__badge) {
  color: var(--bb-rescue-sosBadgeInk);
  background: var(--bb-rescue-sosBadgeFill);
}
:global(:root.dark .sos-severity-card) { border-color: var(--bb-rescue-sosSeverityEdge); }
:global(:root.dark .sos-severity-card.is-selected) {
  border-color: var(--bb-rescue-sosSelectedEdge);
  background: var(--bb-rescue-sosSelectedFill);
}
:global(:root.dark .sos-sheet__map-wrap) { border-color: var(--bb-rescue-sosMapEdge); }
</style>
