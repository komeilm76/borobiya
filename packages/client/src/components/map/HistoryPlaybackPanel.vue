<template>
  <v-card
    class="history-playback bb-floating-card bb-motion-rise"
    :class="{ 'history-playback--open': isOpen, 'history-playback--away': showReturnToTrack, 'history-playback--managed': managedBack }"
    elevation="3"
    rounded="xl"
  >
    <header class="history-playback__header">
      <span
        class="history-playback__indicator"
        :class="{
          'history-playback__indicator--playing': api.playing.value,
          'history-playback__indicator--loading': api.loading.value && !api.playing.value,
          'history-playback__indicator--ready': api.canPlay.value && !api.playing.value && !api.loading.value
        }"
        aria-hidden="true"
      />
      <div class="history-playback__title-block">
        <h2>تاریخچهٔ مسیر</h2>
        <p v-if="isOpen">بازه، سرعت و پیمایش مسیر</p>
        <p v-else class="history-playback__preview" role="status">{{ statusLine }}</p>
      </div>
      <div class="history-playback__actions">
        <v-btn
          v-if="showReturnToTrack"
          class="history-playback__return"
          variant="tonal"
          color="primary"
          size="small"
          rounded="lg"
          prepend-icon="mdi-map-marker-path"
          :disabled="api.loading.value"
          @click="emit('return-to-track')"
        >
          بازگشت به مسیر
        </v-btn>
        <v-btn
          v-if="!isOpen && api.canPlay.value && !api.loading.value"
          class="history-playback__quick-play"
          :variant="api.playing.value ? 'tonal' : 'flat'"
          :color="api.playing.value ? 'error' : 'primary'"
          size="small"
          rounded="lg"
          :prepend-icon="api.playing.value ? 'mdi-pause' : 'mdi-play'"
          :aria-label="api.playing.value ? 'توقف پخش مسیر' : 'پخش مسیر'"
          @click="api.toggle()"
        >
          {{ api.playing.value ? 'توقف' : 'پخش' }}
        </v-btn>
        <v-btn
          v-if="!expanded"
          class="history-playback__toggle"
          variant="tonal"
          color="primary"
          size="small"
          rounded="lg"
          :prepend-icon="isOpen ? 'mdi-chevron-up' : 'mdi-tune-variant'"
          :aria-label="isOpen ? 'بستن پنل تاریخچه' : 'باز کردن پنل تاریخچه'"
          :aria-expanded="isOpen"
          aria-controls="history-playback-controls"
          :title="isOpen ? 'بستن پنل تاریخچه' : 'باز کردن پنل تاریخچه'"
          @click="isOpen = !isOpen"
        >
          {{ isOpen ? 'بستن' : 'جزئیات' }}
        </v-btn>
      </div>
    </header>

    <div id="history-playback-controls" v-show="isOpen" class="history-playback__body">
      <div class="history-playback__source" role="group" aria-label="منبع مسیر">
        <span class="history-playback__hint" aria-hidden="true">منبع مسیر</span>
        <v-btn-toggle
          :model-value="api.sourceKind.value"
          density="compact"
          color="primary"
          mandatory
          divided
          @update:model-value="chooseSource"
        >
          <v-btn value="own">مسیر خودم</v-btn>
          <v-btn value="grant">مسیر همراهم</v-btn>
        </v-btn-toggle>
      </div>

      <div v-if="api.sourceKind.value === 'grant'" class="history-playback__grants">
        <div class="history-playback__grants-bar">
          <span class="history-playback__hint">اشتراک‌های دریافتی</span>
          <v-btn
            size="x-small"
            variant="text"
            color="primary"
            :loading="api.grantsLoading.value"
            aria-label="تازه‌سازی فهرست اشتراک‌های تاریخچه"
            @click="api.loadShares()"
          >
            تازه‌سازی
          </v-btn>
        </div>
        <p v-if="api.grantsLoading.value && !api.grants.value.length" class="history-playback__hint" role="status">
          در حال خواندن اشتراک‌ها…
        </p>
        <template v-else-if="api.grants.value.length">
          <v-select ref="grantSelect" v-model:menu="menus.grantOpen.value" :menu-props="menus.grantProps.value"
            :model-value="api.grantId.value"
            :items="grantOptions"
            :list-props="grantListProps"
            item-title="label"
            item-value="id"
            label="کدام اشتراک"
            density="compact"
            variant="outlined"
            hide-details="auto"
            @update:model-value="chooseGrant"
          />
          <p v-if="api.grantsFailed.value" class="history-playback__hint">
            آخرین تازه‌سازی فهرست ناموفق بود؛ فهرست قبلی نمایش داده می‌شود.
          </p>
          <p v-else class="history-playback__hint">
            بازه و چگالی را صاحب اشتراک تعیین کرده است؛ برای همین انتخاب بازه برای این بخش غیرفعال است.
          </p>
        </template>
        <p v-else-if="api.grantsFailed.value" class="history-playback__hint" role="status">
          خواندن فهرست اشتراک‌ها ناموفق بود؛ روی «تازه‌سازی» بزنید تا دوباره بررسی شود.
        </p>
        <p v-else class="history-playback__hint">
          هنوز کسی مسیر گذشته‌اش را با شما به اشتراک نگذاشته است.
        </p>
      </div>

      <div v-else class="history-playback__range">
        <span class="history-playback__hint">بازهٔ مسیر</span>
        <div class="history-playback__chips" role="group" aria-label="بازه‌های آماده">
          <v-chip tag="button" type="button"
            v-for="preset in presets"
            :key="preset.id"
            :variant="preset.days === api.presetDays.value ? 'flat' : 'outlined'"
            :color="preset.days === api.presetDays.value ? 'primary' : undefined"
            :aria-pressed="preset.days === api.presetDays.value"
            size="small"
            class="history-playback__chip"
            @click="api.selectPreset(preset.days)"
          >
            {{ presetLabel(preset.days) }}
          </v-chip>
        </div>

        <div class="history-playback__fields">
          <label class="history-playback__field">
            <span>از</span>
            <input ref="fromInputElement" v-model="fromField" type="datetime-local" :max="toField || undefined"
              :aria-invalid="draftProblem?.field === 'from' ? 'true' : undefined"
              :aria-describedby="draftProblem?.field === 'from' ? 'history-playback-draft-error' : undefined" />
          </label>
          <label class="history-playback__field">
            <span>تا</span>
            <input ref="toInputElement" v-model="toField" type="datetime-local" :min="fromField || undefined"
              :aria-invalid="draftProblem?.field === 'to' ? 'true' : undefined"
              :aria-describedby="draftProblem?.field === 'to' ? 'history-playback-draft-error' : undefined" />
          </label>
          <v-btn
            class="history-playback__apply"
            size="small"
            variant="tonal"
            color="primary"
            :loading="api.loading.value"
            :disabled="api.loading.value"
            @click="applyManualRange"
          >
            نمایش
          </v-btn>
        </div>
        <p v-if="draftProblem" id="history-playback-draft-error" class="history-playback__draft-error" role="alert">
          {{ playbackIssueText(draftProblem.issue) }}
          {{ api.hasTrack.value ? 'مسیر قبلی تا اصلاح تاریخ‌ها روی نقشه می‌ماند.' : 'تاریخ‌ها را اصلاح کنید و دوباره نمایش را بزنید.' }}
        </p>
      </div>

      <div class="history-playback__transport" role="group" aria-label="کنترل پخش">
        <v-btn
          icon
          variant="text"
          size="small"
          :disabled="!api.canPlay.value || api.loading.value"
          aria-label="بازگشت به موقعیت ثبت‌شدهٔ قبل"
          title="بازگشت به موقعیت ثبت‌شدهٔ قبل"
          @click="api.stepPrevious()"
        >
          <v-icon icon="mdi-skip-previous-outline" />
        </v-btn>
        <v-btn
          class="history-playback__play"
          icon
          variant="flat"
          color="primary"
          :disabled="!api.canPlay.value || api.loading.value"
          :aria-label="api.playing.value ? 'توقف پخش' : 'پخش مسیر'"
          :title="api.playing.value ? 'توقف پخش' : 'پخش مسیر'"
          @click="api.toggle()"
        >
          <v-icon :icon="api.playing.value ? 'mdi-pause' : 'mdi-play'" />
        </v-btn>
        <v-btn
          icon
          variant="text"
          size="small"
          :disabled="!api.canPlay.value || api.loading.value"
          aria-label="رفتن به موقعیت ثبت‌شدهٔ بعد"
          title="رفتن به موقعیت ثبت‌شدهٔ بعد"
          @click="api.stepNext()"
        >
          <v-icon icon="mdi-skip-next-outline" />
        </v-btn>
        <span class="history-playback__clock" :aria-label="`لحظهٔ پخش‌شده: ${currentTime}`">
          {{ currentTime }}
        </span>
        <v-select ref="speedSelect" v-model:menu="menus.speedOpen.value" :menu-props="menus.speedProps.value"
          :model-value="api.speed.value"
          class="history-playback__speed"
          :items="speedOptions"
          :list-props="speedListProps"
          item-title="label"
          item-value="value"
          density="compact"
          variant="outlined"
          hide-details
          aria-label="سرعت پخش"
          :disabled="!api.canPlay.value || api.loading.value"
          @update:model-value="chooseSpeed"
        />
      </div>

      <v-slider
        class="history-playback__scrub"
        :model-value="scrubValue"
        :min="0"
        :max="1"
        :step="0.001"
        thumb-size="14"
        color="primary"
        hide-details
        :disabled="!api.canPlay.value || api.loading.value"
        aria-label="جابه‌جایی در مسیر"
        @update:model-value="scrub"
      />

      <p class="history-playback__status" role="status" aria-live="polite">{{ statusLine }}</p>
      <v-btn
        v-if="api.loadIssue.value === 'request_failed' && !api.loading.value"
        class="history-playback__retry"
        variant="tonal"
        color="primary"
        size="small"
        @click="api.load()"
      >
        دوباره تلاش کنید
      </v-btn>
    </div>
  </v-card>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { formatDuration } from "@/sharing/share-form";
import { usePlaybackMenus } from "@/history/use-playback-menus";
import { historyDraftProblem, historyPanelInitiallyOpen, playbackSpeedLabel } from "@/history/playback-panel";
import {
  formatLocalTime,
  playbackIssueText,
  PLAYBACK_SPEEDS,
  rangePresets,
  type PlaybackIssue
} from "@/history/playback";
import type { HistoryPlayback } from "@/composables/use-history-playback";

/**
 * The transport and range controls for history playback.
 *
 * Domain state/actions stay in `useHistoryPlayback`; only draft validation, copy and optional
 * nested-menu presentation belong here. Local browser tests exercise the actual select menus.
 * Each error names what the user can do about it, not just that something failed.
 */
const props = defineProps<{ api: HistoryPlayback; showReturnToTrack: boolean; expanded?: boolean; managedBack?: boolean; active?: boolean }>();
// Stable objects preserve Vuetify props plus supported fallthrough ARIA attributes.
const grantListProps = { class: "history-playback__grant-options", "aria-label": "اشتراک‌های تاریخچهٔ دریافتی" };
const speedListProps = { class: "history-playback__speed-options", "aria-label": "سرعت پخش" };
const grantSelect = ref<{ $el: HTMLElement } | null>(null), speedSelect = ref<{ $el: HTMLElement } | null>(null);
const menus = usePlaybackMenus({ managed: computed(() => !!props.managedBack), active: computed(() => props.active !== false),
  grantAvailable: computed(() => props.api.sourceKind.value === "grant" && props.api.grants.value.length > 0),
  speedAvailable: computed(() => props.api.canPlay.value && !props.api.loading.value),
  focus: menu => (menu === "grant" ? grantSelect : speedSelect).value?.$el.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true }) });
defineExpose({ dismiss: menus.dismiss });
const emit = defineEmits<{ "return-to-track": [] }>();
const route = useRoute();

const isOpen = ref(historyPanelInitiallyOpen(route.query.historyShare));
// A full-screen phone dialog must show the complete controls on every open, not
// the old sheet's compact preview. Wider in-flow panels keep their own toggle.
watch(() => props.expanded, (expanded) => { if (expanded) isOpen.value = true; }, { immediate: true });
const fromField = ref("");
const toField = ref("");
const fromInputElement = ref<HTMLInputElement | null>(null);
const toInputElement = ref<HTMLInputElement | null>(null);
const draftProblem = ref<ReturnType<typeof historyDraftProblem>>(null);
watch([fromField, toField, () => props.api.sourceKind.value], () => { draftProblem.value = null; });

watch(
  () => route.query.historyShare,
  (shareQuery) => {
    const shareId = Array.isArray(shareQuery) ? shareQuery[0] : shareQuery;
    if (typeof shareId === "string" && shareId.trim().length > 0) {
      isOpen.value = true;
      props.api.selectSource("grant");
      props.api.selectGrant(shareId.trim());
    }
  },
  { immediate: true }
);

const presets = rangePresets();
const speedOptions = PLAYBACK_SPEEDS.map((value) => ({ value, label: playbackSpeedLabel(value) }));

// The composable owns the committed range; these fields are the *draft* the user edits, and "نمایش"
// hands it back. One direction only, so a preset press refills the inputs while typing never fires a
// request per keystroke.
watch(
  () => [props.api.fromInput.value, props.api.toInput.value],
  ([from, to]) => {
    fromField.value = from;
    toField.value = to;
  },
  { immediate: true }
);

function issueText(code: PlaybackIssue | null | undefined): string | null {
  return code ? playbackIssueText(code) : null;
}

const grantOptions = computed(() =>
  props.api.grants.value.map((grant) => ({
    id: grant.id,
    // The grant's own window, not the picker's: this is the range the owner permitted, and the label is
    // the only place a receiver can see it.
    label: `${grant.owner.username} · ${formatLocalTime(Date.parse(grant.from), { withDate: true })} تا ${formatLocalTime(
      Date.parse(grant.to),
      { withDate: true }
    )} · ${grant.maxPoints ? `${grant.maxPoints.toLocaleString("fa-IR")} نقطه` : "همهٔ نقاط"}`
  }))
);

const pointCount = computed(() => `${props.api.points.value.length.toLocaleString("fa-IR")} نقطه`);

const currentTime = computed(() =>
  props.api.bounds.value ? formatLocalTime(props.api.cursorMs.value) : "—"
);

const scrubValue = computed(() => props.api.progress.value);

const statusLine = computed(() => {
  const api = props.api;
  if (api.loading.value) return "در حال خواندن تاریخچه…";
  const problem = issueText(api.windowIssue.value ?? api.loadIssue.value);
  if (problem) return problem;
  if (!api.hasTrack.value) {
    return api.sourceKind.value === "grant"
      ? "در این اشتراک نقطه‌ای یافت نشد؛ شاید مسیر در این بازه ثبت نشده باشد."
      : "در این بازه چیزی ثبت نشده است.";
  }
  const span = api.bounds.value ? Math.round((api.bounds.value.endMs - api.bounds.value.startMs) / 60_000) : 0;
  const parts = [`${pointCount.value} · ${formatDuration(span)}`];
  if (api.sampling.value.sampled) {
    parts.push(
      `نمونه‌برداری‌شده: ${api.points.value.length.toLocaleString("fa-IR")} از ${api.totalPoints.value.toLocaleString(
        "fa-IR"
      )} نقطهٔ ثبت‌شده`
    );
  }
  const selected = api.grants.value.find((grant) => grant.id === api.grantId.value);
  if (api.sourceKind.value === "grant" && selected) parts.push(`اشتراک ${selected.owner.username}`);
  return parts.join(" · ");
});

/** Same human units as the share dialog, so «۷ روز» here and there mean the same span. */
function presetLabel(days: number): string {
  return formatDuration(days * 1440);
}

function chooseSource(value: unknown): void {
  const kind = value === "grant" ? "grant" : "own";
  if (kind === "own") {
    fromField.value = props.api.fromInput.value;
    toField.value = props.api.toInput.value;
  }
  props.api.selectSource(kind);
}

function chooseGrant(value: unknown): void {
  if (typeof value === "string" && value) props.api.selectGrant(value);
}

function applyManualRange(): void {
  if (props.api.loading.value) return;
  // An untouched preset contains precise instants (even across a DST repeat).
  // Re-parse only a changed draft; pressing Show again retries that preset.
  if (props.api.presetDays.value !== 0 && fromField.value && toField.value &&
      fromField.value === props.api.fromInput.value && toField.value === props.api.toInput.value) {
    draftProblem.value = null;
    void props.api.load();
    return;
  }
  const problem = historyDraftProblem(fromField.value, toField.value, Date.now());
  if (problem) {
    draftProblem.value = problem;
    void nextTick(() => (problem.field === "from" ? fromInputElement.value : toInputElement.value)?.focus());
    return;
  }
  draftProblem.value = null;
  void props.api.setManualRange(fromField.value, toField.value);
}

function chooseSpeed(value: unknown): void {
  if (typeof value === "number") props.api.setSpeed(value);
}

function scrub(value: number | readonly number[]): void {
  const ratio = Array.isArray(value) ? value[0] : value;
  if (typeof ratio === "number" && Number.isFinite(ratio)) props.api.seekProgress(ratio);
}
</script>

<style scoped>
.history-playback {
  display: flex;
  width: min(24rem, 100%);
  max-height: calc(100% - 2rem);
  flex-direction: column;
  container-type: inline-size;
  padding: 0.7rem 0.85rem;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.1);
  color: #193536;
  background: rgba(var(--v-theme-surface), 0.95);
  backdrop-filter: blur(12px);
  pointer-events: auto;
  overflow: hidden auto;
}

.history-playback__header {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}

.history-playback__indicator {
  width: 0.65rem;
  height: 0.65rem;
  flex: 0 0 auto;
  border-radius: 50%;
  background: #7d9291;
}

.history-playback__indicator--playing {
  background: #1f8a5b;
  box-shadow: 0 0 0 4px rgba(31, 138, 91, 0.18);
}

.history-playback__indicator--loading { background: #c57b14; }
.history-playback__indicator--ready { background: var(--bb-color-primary); }

.history-playback__title-block {
  min-width: 0;
  flex: 1 1 auto;
}

.history-playback__title-block p {
  margin: 0.12rem 0 0;
  color: #536d6c;
  font-size: 0.82rem;
  line-height: 1.55;
}

.history-playback__title-block h2 {
  margin: 0;
  font-size: 0.95rem;
  font-weight: 800;
  line-height: 1.4;
}

.history-playback__actions {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  flex: 0 0 auto;
  margin-inline-start: auto;
}

/* When away from the track, keep its return action with the history controls. The card is
 * at most 24rem wide: give the actions their own row instead of squeezing the title or
 * overflowing onto the map, even when the panel is collapsed on a phone. */
.history-playback--away .history-playback__header {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: start;
}

.history-playback--away .history-playback__indicator { margin-top: 0.35rem; }

.history-playback--away .history-playback__actions {
  grid-column: 1 / -1;
  width: 100%;
  min-width: 0;
  margin-inline-start: 0;
  justify-content: flex-end;
  flex-wrap: wrap;
}

.history-playback__preview {
  white-space: normal;
  overflow-wrap: anywhere;
}

.history-playback__body {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  margin-top: 0.7rem;
  padding-top: 0.7rem;
  border-top: 1px solid rgba(var(--v-theme-on-surface), 0.12);
}

.history-playback__source,
.history-playback__grants,
.history-playback__range,
.history-playback__transport {
  padding: 0.6rem;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.1);
  border-radius: var(--bb-radius-nested, 16px);
  background: rgba(var(--v-theme-on-surface), 0.035);
}

.history-playback__source,
.history-playback__grants,
.history-playback__range {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.history-playback__source :deep(.v-btn-toggle) {
  width: 100%;
}

.history-playback__source :deep(.v-btn) {
  flex: 1 1 0;
  min-width: 0;
}

.history-playback__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.history-playback__chip {
  cursor: pointer;
}

.history-playback__fields {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0.4rem;
}

.history-playback__field {
  display: flex;
  min-width: min(10rem, 100%);
  flex: 1 1 10rem;
  flex-direction: column;
  gap: 0.15rem;
  color: #536d6c;
  font-size: 0.82rem;
  font-weight: 700;
}

.history-playback__field input {
  width: 100%;
  min-width: 0;
  padding: 0.3rem 0.4rem;
  border: 1px solid var(--bb-color-muted);
  border-radius: 0.5rem;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 1rem;
}

.history-playback__field input:focus-visible {
  outline: 2px solid var(--bb-color-primary);
  outline-offset: 2px;
}
.history-playback__field input[aria-invalid="true"] { border-color: rgb(var(--v-theme-error)); }
.history-playback__draft-error { margin: 0; padding: .5rem .6rem; border-radius: .6rem;
  border: 1px solid rgb(var(--v-theme-error)); color: rgb(var(--v-theme-error));
  background: rgba(var(--v-theme-error), .07); font-size: .82rem; line-height: 1.6; }

.history-playback__apply { min-height: 44px;
  flex: 0 0 auto;
}

.history-playback__transport {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem;
}

.history-playback__clock {
  min-width: 4.5rem;
  flex: 1 1 auto;
  font-size: 0.82rem;
  font-variant-numeric: tabular-nums;
  text-align: center;
}

.history-playback__speed {
  width: 5.5rem;
  flex: 0 0 auto;
}

.history-playback__status,
.history-playback__grants-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.history-playback__hint {
  margin: 0;
  color: #536d6c;
  font-size: 0.82rem;
  line-height: 1.6;
}

.history-playback__retry { min-height: 44px; align-self: flex-start; }

.history-playback__status {
  margin: 0;
  padding: 0.55rem 0.65rem;
  border-radius: var(--bb-radius-nested, 16px);
  background: rgba(var(--v-theme-primary), 0.08);
  font-size: 0.82rem;
  line-height: 1.6;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.history-playback__toggle:focus-visible,
.history-playback__quick-play:focus-visible,
.history-playback__return:focus-visible,
.history-playback__chip:focus-visible {
  outline: 2px solid var(--bb-color-primary);
  outline-offset: 2px;
}

:global(:root.dark .history-playback) {
  background: rgba(var(--v-theme-surface), 0.94);
  color: #edf5f2;
}

:global(:root.dark .history-playback__title-block p),
:global(:root.dark .history-playback__status),
:global(:root.dark .history-playback__hint),
:global(:root.dark .history-playback__field) {
  color: var(--bb-color-muted);
}

:global(:root.dark .history-playback__field input) {
  border-color: var(--bb-color-muted);
}

@media (max-width: 1023px) {
  .history-playback {
    width: 100%;
    max-height: min(56dvh, 26rem);
    padding: 0.6rem 0.75rem;
    overscroll-behavior: contain;
  }

  .history-playback:not(.history-playback--open) {
    max-height: none;
    overflow: hidden;
  }

  .history-playback__header {
    position: sticky;
    top: 0;
    z-index: 1;
    min-height: 2.75rem;
    background: rgba(var(--v-theme-surface), 0.98);
  }

  :global(:root.dark .history-playback__header) {
    background: rgba(var(--v-theme-surface), 0.98);
  }
}

/* Zoom, side panels and narrow phones are sized by the card, not by the viewport. */
@container (max-width: 320px) {
  .history-playback__header {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: start;
  }
  .history-playback__indicator { margin-top: 0.35rem; }
  .history-playback__actions {
    grid-column: 1 / -1;
    width: 100%;
    min-width: 0;
    margin-inline-start: 0;
  }
  .history-playback__actions :deep(.v-btn) {
    min-width: 0;
    min-height: 44px;
    height: auto;
    flex: 1 1 auto;
  }
  .history-playback__actions :deep(.v-btn__content),
  .history-playback__source :deep(.v-btn__content) {
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .history-playback__source :deep(.v-btn) { min-height: 44px; height: auto; }
  .history-playback__field { flex: 1 1 100%; }
  .history-playback__apply { flex: 1 1 100%; min-height: 44px; }
}

:global(:root.dark .history-playback__source),
:global(:root.dark .history-playback__grants),
:global(:root.dark .history-playback__range),
:global(:root.dark .history-playback__transport) {
  background: var(--bb-color-inset);
  border-color: var(--bb-color-outline);
}
/* The managed parent dialog already owns scrolling; do not nest a sticky scroller inside it. */
.history-playback--managed { max-height: none; overflow: visible; }
.history-playback--managed .history-playback__header { position: static; }
</style>
