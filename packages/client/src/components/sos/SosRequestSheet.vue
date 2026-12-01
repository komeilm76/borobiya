<template>
  <v-bottom-sheet
    :model-value="modelValue"
    inset
    scrollable
    max-width="740"
    :persistent="sos.submitting.value || cancellation.submitting.value"
    @update:model-value="onVisibility"
  >
    <v-card rounded="t-xl" class="sos-sheet">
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
        <div v-if="cancellation.cancelled.value" class="sos-sheet__result" role="status" aria-live="polite">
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
            <v-btn v-if="!cancellation.blocked.value" variant="text" color="error" rounded="lg" prepend-icon="mdi-close-circle-outline" @click="cancellation.show()">
              لغو این درخواست
            </v-btn>
            <v-btn variant="tonal" color="primary" rounded="lg" :to="{ path: '/_user/sos-history', query: { request: sos.createdRequestId.value } }" @click="close">
              پیگیری در سوابق
            </v-btn>
            <v-btn variant="tonal" color="primary" rounded="lg" @click="startFresh">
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
            <v-btn variant="text" color="error" rounded="lg" :disabled="sos.submitting.value" @click="cancellation.show()">
              لغو این درخواست
            </v-btn>
            <v-btn variant="text" rounded="lg" :disabled="sos.submitting.value" @click="startFresh">
              ثبت درخواست جدید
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
              v-model="sos.incidentTypeId.value"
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

            <p v-if="sos.locationHint.value" id="sos-location-hint" class="sos-sheet__help mb-2 text-warning" role="status">
              {{ sos.locationHint.value }}
            </p>
            <p v-else-if="showValidation && locationIssue" id="sos-location-hint" class="sos-sheet__help mb-2 text-error" role="alert">
              {{ sosIssueMessage(locationIssue.code) }}
            </p>
            <p v-else-if="sos.location.value" class="mb-2 text-xs opacity-80" role="status">
              <template v-if="sos.location.value.isManual">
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

            <div class="sos-sheet__pick-modes" role="group" aria-label="روش انتخاب موقعیت حادثه">
              <button type="button" :aria-pressed="pickerMode === 'direct'" :disabled="sos.submitting.value"
                @click="setPickerMode('direct')">لمس نقشه</button>
              <button id="sos-pick-center" type="button" :aria-pressed="pickerMode === 'center'" :disabled="sos.submitting.value"
                @click="setPickerMode('center')">پین وسط نقشه</button>
            </div>
            <div class="sos-sheet__map-wrap" :class="{ 'pointer-events-none': sos.submitting.value }">
              <MapCanvas
                :style-url="mapStyleUrl"
                :constrain-bounds="false"
                :aria-label="pickerMode === 'center' ? 'نقشهٔ محل حادثه؛ نقشه را زیر پین ثابت جابه‌جا کنید و سپس تأیید کنید' : 'نقشهٔ انتخاب محل حادثه؛ برای تعیین دستی نقطه روی نقشه ضربه بزنید'"
                @ready="onPickerMapReady"
              />
              <MapCenterPin v-if="pickerMode === 'center'" />
            </div>
            <div v-if="pickerMode === 'center'" class="sos-sheet__center-actions">
              <p role="status">{{ centerPreview
                ? `زیر پین: ${centerPreview.lat.toFixed(6)}, ${centerPreview.lon.toFixed(6)}`
                : 'نقشه را جابه‌جا کنید؛ پس از توقف، مختصات زیر پین نمایش داده می‌شود.' }}
                {{ centerConfirmed ? 'موقعیت زیر پین تأیید شد.' : 'برای ثبت موقعیت، پین را تأیید کنید.' }}</p>
              <button type="button" :disabled="!mapInstance || sos.submitting.value"
                @click="mapInstance?.getCanvas().focus({ preventScroll: true })">حرکت نقشه با صفحه‌کلید</button>
              <button id="sos-center-confirm" type="button" :disabled="!centerPreview || sos.submitting.value"
                @click="confirmCenterLocation">تأیید محل زیر پین</button>
              <p v-if="centerPickerError" role="alert">{{ centerPickerError }}</p>
            </div>
            <p id="sos-location-help" class="sos-sheet__help mt-1">
              موقعیت برای ارسال لازم است. در حالت لمس، روی نقشه ضربه بزنید؛ در حالت پین، نقشه را جابه‌جا و محل زیر پین را تأیید کنید. ورود مختصات در کادرهای زیر نیز ممکن است.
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
    <SosCancellationDialog :cancellation="cancellation" />
  </v-bottom-sheet>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import type { Map as MapLibreMap, MapMouseEvent, Marker } from "maplibre-gl";
import MapCanvas from "@/components/map/MapCanvas.vue";
import MapCenterPin from "@/components/map/MapCenterPin.vue";
import { centerPinPoint, type MapPickMode, type PickedMapPoint } from "@/map/center-pin";
import { mapStyleForTheme } from "@/components/map/map-canvas-options";
import { useSosRequest } from "@/composables/use-sos-request";
import { useSosCancellation } from "@/composables/use-sos-cancellation";
import SosCancellationDialog from "@/components/sos/SosCancellationDialog.vue";
import { SOS_DESCRIPTION_MAX_LENGTH, SOS_SEVERITY_OPTIONS, shouldResetSosOnClose, sosIssueMessage } from "@/sos/sos-form";
import { useAuthStore } from "@/stores/auth";
import { useThemeStore } from "@/stores/theme";

const props = defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{
  (event: "update:modelValue", value: boolean): void;
}>();

const auth = useAuthStore();
const theme = useThemeStore();

const sos = useSosRequest({
  ownerId: computed(() => auth.user?.id ?? null),
  accessToken: computed(() => auth.accessToken),
  ensureSession: () => auth.ensureSession()
});

const cancellation = useSosCancellation(computed(() => auth.accessToken), sos.createdRequestId, computed(() => auth.user?.id ?? null));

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
    if (selector) formElement.value?.querySelector<HTMLElement>(selector)?.focus();
    return;
  }
  // A prior GPS/tap location is not the draft under a moved center pin.
  if (pickerMode.value === "center" && !centerConfirmed.value) {
    centerPickerError.value = "ابتدا محل زیر پین را تأیید کنید یا به حالت لمس نقشه برگردید.";
    formElement.value?.querySelector<HTMLElement>("#sos-center-confirm")?.focus();
    return;
  }
  void sos.submit();
}

const cameraInput = ref<HTMLInputElement | null>(null);
const galleryInput = ref<HTMLInputElement | null>(null);

const mapInstance = shallowRef<MapLibreMap | null>(null);
const pinMarker = shallowRef<Marker | null>(null);
const pickerMode = ref<MapPickMode>("direct");
const centerPreview = ref<PickedMapPoint | null>(null);
const centerConfirmed = ref(false);
const centerPickerError = ref<string | null>(null);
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
    return;
  }

  if (!pinMarker.value) {
    // MapCanvas already loaded MapLibre before emitting ready; do not import it again here.
    const marker = new MarkerClass({ color: "#dc2626", draggable: true })
      .setLngLat([current.lon, current.lat])
      .addTo(map);
    marker.on("dragend", () => {
      const point = marker.getLngLat();
      sos.setManualLocation(point.lat, point.lng);
    });
    pinMarker.value = marker;
  } else {
    pinMarker.value.setLngLat([current.lon, current.lat]);
  }
  if (recenter) map.easeTo({
    center: [current.lon, current.lat],
    zoom: Math.max(map.getZoom(), 14),
    duration: 250
  });
}

function onPickerMapReady(map: MapLibreMap, MarkerClass: typeof Marker): void {
  detachPickerEvents?.();
  mapInstance.value = map;
  markerConstructor = MarkerClass;
  const onClick = (event: MapMouseEvent) => {
    if (pickerMode.value === "direct" && !sos.submitting.value)
      sos.setManualLocation(event.lngLat.lat, event.lngLat.lng);
  };
  const onMoveStart = () => {
    if (pickerMode.value !== "center") return;
    centerConfirmed.value = false;
    centerPreview.value = null;
  };
  const onMoveEnd = () => {
    if (pickerMode.value === "center") centerPreview.value = centerPinPoint(map);
  };
  map.on("click", onClick);
  map.on("movestart", onMoveStart);
  map.on("moveend", onMoveEnd);
  detachPickerEvents = () => {
    map.off("click", onClick);
    map.off("movestart", onMoveStart);
    map.off("moveend", onMoveEnd);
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

function startFresh(): void {
  if (sos.submitting.value || cancellation.submitting.value) return;
  showValidation.value = false;
  cancellation.reset();
  sos.reset();
  setPickerMode("direct");
  sos.prepareForOpen();
}

function onVisibility(next: boolean): void {
  if (!next && (sos.submitting.value || cancellation.submitting.value)) return;
  emit("update:modelValue", next);
}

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
    showValidation.value = false;
    cancellation.dismiss();
    detachPickerEvents?.();
    detachPickerEvents = null;
    pickerMode.value = "direct";
    centerPreview.value = null;
    centerConfirmed.value = false;
    centerPickerError.value = null;
    pinMarker.value?.remove();
    pinMarker.value = null;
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

.sos-sheet__pick-modes { display: flex; gap: .5rem; flex-wrap: wrap; margin: .4rem 0; }
.sos-sheet__pick-modes button, .sos-sheet__center-actions button {
  min-height: 44px; padding: .4rem .85rem; border: 1px solid var(--bb-rescue-sosMapEdge);
  border-radius: 12px; background: rgb(var(--v-theme-surface)); color: rgb(var(--v-theme-on-surface));
  font: inherit; font-weight: 700; cursor: pointer;
}
.sos-sheet__pick-modes button[aria-pressed="true"], .sos-sheet__center-actions #sos-center-confirm:not(:disabled) {
  border-color: rgb(var(--v-theme-primary)); background: rgb(var(--v-theme-primary)); color: rgb(var(--v-theme-on-primary));
}
.sos-sheet__pick-modes button:focus-visible, .sos-sheet__center-actions button:focus-visible {
  outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 2px;
}
.sos-sheet__pick-modes button:disabled, .sos-sheet__center-actions button:disabled { opacity: .55; cursor: not-allowed; }
.sos-sheet__center-actions { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .4rem; margin-top: .5rem; }
.sos-sheet__center-actions p { margin: 0; font-size: .875rem; line-height: 1.5; }
.sos-sheet__center-actions p[role="alert"] { color: rgb(var(--v-theme-error)); width: 100%; }
.sos-sheet__map-wrap {
  position: relative;
  height: 15.5rem;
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
