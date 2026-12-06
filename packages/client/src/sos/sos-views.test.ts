import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useSosSheetStore } from "@/stores/sos-sheet";

const appSource = readFileSync(resolve(import.meta.dirname, "../App.vue"), "utf8");
const triggerSource = readFileSync(
  resolve(import.meta.dirname, "../components/sos/SosTriggerButton.vue"),
  "utf8"
);
const sheetSource = readFileSync(
  resolve(import.meta.dirname, "../components/sos/SosRequestSheet.vue"),
  "utf8"
);

describe("Always-accessible SOS trigger and bottom-sheet UI (T3.2.4)", () => {
  it("opens and closes the shared SOS sheet store cleanly", () => {
    setActivePinia(createPinia());
    const store = useSosSheetStore();
    expect(store.open).toBe(false);
    store.openSheet();
    expect(store.open).toBe(true);
    store.closeSheet();
    expect(store.open).toBe(false);
  });

  it("mounts the prominent red SOS button and bottom sheet globally in App.vue", () => {
    expect(appSource).toContain("<SosTriggerButton");
    expect(appSource).toContain("<SosRequestSheet");
    expect(appSource).toContain("auth.isAuthenticated && !!auth.user && !auth.mustCompleteSecurityQuestions");
    expect(appSource).toContain('route.name !== "admin-dispatch"'); // Dispatch handles received SOS, not new requests.
    expect(appSource).toContain(`<SosTriggerButton v-if="showSosButton && route.name !== 'user-map-v2'"`);
    expect(appSource).toContain('<SosRequestSheet v-if="showSosButton"');
    expect(appSource).toContain('if (!visible) sosSheet.closeSheet();'); // Close if navigation enters dispatch.
    expect(triggerSource).toContain('data-test="sos-trigger"');
    expect(triggerSource).toContain("prefers-reduced-motion: reduce");
  });

  it("keeps the global emergency trigger recognizable and accessible as an icon-only control", () => {
    expect(triggerSource).toContain('aria-label="باز کردن فرم درخواست امداد فوری (SOS)"');
    expect(triggerSource).toContain('title="باز کردن فرم درخواست امداد فوری (SOS)"');
    expect(triggerSource).toContain('aria-haspopup="dialog"');
    expect(triggerSource).toContain('icon="mdi-alarm-light" size="24"');
    expect(triggerSource).toContain('aria-hidden="true"');
    expect(triggerSource).not.toContain("sos-fab__label");
    expect(triggerSource).toMatch(/\.sos-fab\s*\{[^}]*width: 48px;[^}]*height: 48px;[^}]*padding: 0;[^}]*border-radius: var\(--bb-map-action-radius, var\(--bb-radius-control, 14px\)\);/s);
    expect(triggerSource).toContain(".sos-fab:focus-visible");
    expect(triggerSource).toContain('@click="$emit(\'trigger\')"');
  });

  it("renders a Vuetify bottom sheet with severity, incident type, map picker, and camera/gallery upload", () => {
    expect(sheetSource).toContain("<v-bottom-sheet");
    expect(sheetSource).toContain("<MapCanvas");
    expect(sheetSource).toContain('capture="environment"');
    expect(sheetSource).toContain('accept="image/jpeg,image/png,image/webp"');
    expect(sheetSource).toContain("sos.retryPhotoUpload()");
    expect(sheetSource).toContain("@update:model-value=\"onLatTyped\"");
    expect(sheetSource).toContain("@update:model-value=\"onLonTyped\"");
    expect(sheetSource).toContain("map.easeTo(");
    expect(appSource).toContain("if (!visible) sosSheet.closeSheet()");
  });

  it("uses native radios with a named fieldset and visible keyboard focus for SOS severity (T4.4.3)", () => {
    const severity = sheetSource.slice(sheetSource.indexOf('class="sos-sheet__section sos-sheet__severity-fieldset"'), sheetSource.indexOf('class="sos-severity-dot"'));
    expect(severity).toContain('class="sos-sheet__section sos-sheet__severity-fieldset"'); // keep spacing before the next section
    expect(severity).toContain('<legend class="sos-sheet__label">شدت حادثه</legend>');
    expect(severity).toContain('<label');
    expect(severity).toContain('type="radio"');
    expect(severity).toContain('name="sos-severity"');
    expect(severity).toContain(':checked="sos.severity.value === option.value"');
    expect(severity).toContain('@change="sos.severity.value = option.value"');
    expect(severity).not.toContain('role="radio"');
    expect(sheetSource).toMatch(/\.sos-severity-card:focus-within\s*\{[^}]*outline:/s);
    expect(sheetSource).toContain(':disabled="sos.submitting.value"');
  });

  it("reuses the SOS map's loaded Marker constructor rather than starting a second import (T4.4.4)", () => {
    expect(sheetSource).toContain('@ready="onPickerMapReady"');
    expect(sheetSource).toContain("function onPickerMapReady(map: MapLibreMap, MarkerClass: typeof Marker)");
    expect(sheetSource).toContain("markerConstructor = MarkerClass;");
    expect(sheetSource).toContain("const MarkerClass = markerConstructor;");
    expect(sheetSource).toContain("new MarkerClass({ color:");
    expect(sheetSource).toContain('marker.on("dragend", () => {');
    expect(sheetSource).toContain("sos.setManualLocation(point.lat, point.lng)");
    expect(sheetSource).toContain("pinMarker.value.setLngLat([current.lon, current.lat])");
    expect(sheetSource).not.toContain('await import("maplibre-gl")');
    expect(sheetSource).toMatch(/mapInstance\.value = null;\s*markerConstructor = null;/);
  });

  it("keeps the sheet in a non-dismissable attaching state after SOS creation until photo upload settles", () => {
    expect(sheetSource).toContain('v-else-if="sos.createdRequestId.value && sos.submitting.value"');
    expect(sheetSource).toContain('!sos.createdRequestId.value && !sos.isCompleted.value && !sos.awaitingPhotoRetry.value');
    expect(sheetSource).toContain('if (sos.submitting.value || cancellation.submitting.value) return;');
  });

  it("keeps the SOS close control in its own top-aligned mobile header column", () => {
    expect(sheetSource).toContain('class="sos-sheet__close"');
    expect(sheetSource).toContain('aria-label="بستن فرم امداد"');
    expect(sheetSource).toContain('v-card-title class="sos-sheet__header"');
    expect(sheetSource).toMatch(/\.sos-sheet__header\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\) auto;[^}]*white-space: normal;/s);
    expect(sheetSource).toMatch(/\.sos-sheet__title-group\s*\{[^}]*min-width: 0;/s);
    expect(sheetSource).toMatch(/\.sos-sheet__close\s*\{[^}]*align-self: start;[^}]*min-width: 44px;[^}]*min-height: 44px;/s);
    expect(sheetSource).toMatch(/\.sos-sheet__subtitle\s*\{[^}]*white-space: normal;[^}]*overflow-wrap: anywhere;/s);
  });

  it("explains missing SOS fields before sending and never hides validation behind a disabled submit", () => {
    expect(sheetSource).toContain('id="sos-request-form"');
    expect(sheetSource).toContain('@click="submitFromSheet"');
    expect(sheetSource).toContain('@submit.prevent="submitFromSheet"');
    expect(sheetSource).toContain(':disabled="sos.submitting.value"');
    expect(sheetSource).not.toContain(':disabled="!sos.canSubmit.value"');
    expect(sheetSource).toContain('sos.issues.value');
    expect(sheetSource).toContain('sosIssueMessage(');
    expect(sheetSource).toContain('type="button"');
    expect(sheetSource).toContain('درخواست تا تکمیل موارد بالا ارسال نمی‌شود');
    expect(sheetSource).toContain('aria-describedby="sos-readiness"');
    expect(sheetSource).toContain('showValidation.value = true');
    expect(sheetSource).toContain('if (sos.issues.value.length)');
    expect(sheetSource).toContain('void sos.submit()');
    expect(sheetSource).toContain(':error-messages="showValidation && descriptionIssue');
    expect(sheetSource).toContain(':error-messages="showValidation && incidentTypeIssue');
    expect(sheetSource).toContain('id="sos-location-hint"');
    expect(sheetSource).toContain('id="sos-readiness"');
  });

  it("keeps cancel and emergency submit reachable in the narrow bottom-sheet footer", () => {
    expect(sheetSource).toContain("<v-bottom-sheet");
    expect(sheetSource).toContain("    scrollable\n");
    expect(sheetSource).toContain('class="sos-sheet__actions"');
    expect(sheetSource).toContain('data-test="sos-submit"');
    expect(sheetSource).toContain('@submit.prevent="submitFromSheet"');
    // Vuetify's v-card-actions does not wrap and v-btn defaults to flex-shrink: 0.
    // At 320px, two buttons plus a spacer can push the emergency action outside the clipped card.
    // The inset sheet drops to 70% width at 600px, so the footer needs the
    // stacked treatment through small tablets, not just at phone widths.
    const narrow = sheetSource.split("@media (max-width: 700px) {")[1]!.split("@media (max-width: 600px) {")[0]!;
    expect(narrow).toContain('.sos-sheet__actions { flex-wrap: wrap; }');
    expect(narrow).toContain('.sos-sheet__actions :deep(.v-spacer) { display: none; }');
    expect(narrow).toContain('.sos-sheet__actions :deep(.v-btn) { flex: 1 1 100%; min-width: 0; min-height: 44px; height: auto; }');
    expect(narrow).toContain('.sos-sheet__actions :deep(.v-btn__content) { white-space: normal; text-align: center; }');
    expect(sheetSource).toContain('@media (max-width: 600px) {\n  .sos-sheet__severities {');
    expect(sheetSource).toContain('max-height: min(74vh, 42rem);');
  });

});
