import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileStyle, compileTemplate, parse } from "vue/compiler-sfc";

// Source and compiler contracts; docs/TASKS.md forbids mounting Vue components in unit tests.
const source = readFileSync(new URL("./AdminDispatchView.vue", import.meta.url), "utf8");
const template = parse(source).descriptor.template!.content;
const css = parse(source).descriptor.styles[0]!.content;

describe("admin SOS triage flow", () => {
  it("puts selection, incident context and responder action before optional history", () => {
    const responders = template.indexOf('id="dispatch-responders"');
    const queue = template.indexOf('id="dispatch-queue"');
    const map = template.indexOf('<MapCanvas');
    const detail = template.indexOf('id="dispatch-incident"');
    const timeline = template.indexOf('class="mb-3 pa-3 dispatch-mission-timeline"');
    const live = template.indexOf('v-for="mission in activeMissions"');
    expect(responders).toBeGreaterThan(0);
    expect(queue).toBeLessThan(responders);
    expect(responders).toBeLessThan(map);
    expect(map).toBeLessThan(detail);
    expect(detail).toBeLessThan(timeline);
    expect(timeline).toBeLessThan(live);
    expect(template).toContain('v-if="adminSos.selectedRequest" id="dispatch-responders" tabindex="-1"');
    expect(template).toContain('v-if="!adminSos.selectedRequest"');
    expect(template).toContain('v-else-if="adminSos.nearestLoaded" class="responder-list"');
    expect(template).toContain(':disabled="!adminSos.canDispatchSelected"');
  });

  it("keeps incident evidence visible and uses the jump only for navigation, not dispatch", () => {
    const detail = template.slice(template.indexOf('id="dispatch-incident"'), template.indexOf('id="dispatch-dialog-01"'));
    expect(detail).not.toContain('adminSos.selectedRequest.requesterId');
    expect(template).toContain(':user-id="profileUserId ?? adminSos.selectedRequest?.requesterId ?? null"');
    expect(detail).toContain('adminSos.selectedRequest.description');
    expect(detail).toContain('class="admin-dispatch__facts"');
    expect(detail).toContain('adminSos.selectedRequest.location.isManual');
    expect(detail).toContain('adminSos.selectedRequest.location.accuracy !== undefined');
    expect(detail).toContain('adminSos.selectedRequest.photoUrl');
    expect(detail).toContain('class="admin-dispatch__photo-frame"');
    expect(detail).toContain('v-if="compactDispatch" id="dispatch-action-22" class="admin-dispatch__photo-dispatch"');
    expect(detail).toContain('<div v-else-if="compactDispatch" class="admin-dispatch__photo-fallback">');
    expect(detail).toContain('aria-controls="dispatch-responders" @click="focusResponders"');
    expect(detail).not.toContain('admin-dispatch__next');
    expect(detail).not.toContain('id="dispatch-action-21"');
    expect(detail).not.toContain('@click="requestDispatch"');
    const header = template.slice(template.indexOf('class="admin-dispatch__incident-header"'), template.indexOf('id="dispatch-incident-content"'));
    expect(header).toContain('id="dispatch-incident-toggle"');
    expect(header).toContain('id="dispatch-action-21" class="admin-dispatch__incident-map" icon="mdi-map-marker-radius-outline"');
    expect(header).toContain("'نمایش حادثه و امدادگران نزدیک روی نقشه'");
    expect(header).toContain('aria-controls="dispatch-map"');
    expect(header).toContain('@click.stop="focusSelectedIncidentMap"');
    expect(header.indexOf('id="dispatch-action-21"')).toBeLessThan(header.indexOf('id="dispatch-incident-toggle"'));
    expect(header).not.toContain('icon="mdi-alert-circle-outline"');
    expect(header).not.toContain(':title='); // Avoid a native tooltip covering the subtitle.
    expect(header).not.toContain('>روی نقشه</v-btn>');
    expect(header).toContain('class="admin-dispatch__priority-dot" :style="sosPriorityStyle(adminSos.selectedRequest.severity)"');
    expect(header).toContain('role="img" :aria-label="`اولویت: ${severityMeta(adminSos.selectedRequest.severity).label}`"');
    expect(header).toContain('<v-chip id="dispatch-chip-14" class="admin-dispatch__incident-status"');
    expect(header).not.toContain('v-if="!incidentExpanded"');
    expect(header).toContain(':aria-label="statusMeta(adminSos.selectedRequest.status).label"');
    expect(header).toContain('{{ statusMeta(adminSos.selectedRequest.status).queueLabel }}');
    expect(header).not.toContain('severityMeta(adminSos.selectedRequest.severity).label }}</small>');
    // The map jump keeps the incident framed and hands off keyboard focus.
    const mapJump = source.slice(source.indexOf('function focusSelectedIncidentMap(): void {'),
      source.indexOf('function focusNearbyResponder(userId: string): void {'));
    expect(mapJump).toContain('collapseSheetForIncident();');
    expect(mapJump).toContain('incidentExpanded.value = false;');
    expect(mapJump).toContain('frameSelectedIncident();');
    expect(mapJump).toContain('document.getElementById("dispatch-map")');
    expect(mapJump).toContain('scrollIntoView({');
    expect(template).toContain('<MapCanvas id="dispatch-canvas-01" tabindex="-1"');
    expect(mapJump).toContain('document.getElementById("dispatch-canvas-01")?.focus({ preventScroll: true });');
    expect(css).toContain('#dispatch-map { scroll-margin-top: calc(5rem + env(safe-area-inset-top, 0px)); }');
    expect(source).toMatch(/function focusResponders\(\): void \{\s*if \(!adminSos\.selectedRequest\) return;/);
    expect(source).toContain('target.focus({ preventScroll: true });');
    expect(source).toContain('window.matchMedia("(prefers-reduced-motion: reduce)")');
    expect(source).toContain('target.scrollIntoView({');
    expect(source).toContain('if (!adminSos.canDispatchSelected) return;');
  });

  it("scans verified workload honestly and shows location before secondary incident facts", () => {
    expect(template).not.toContain('admin-dispatch__overview'); // One compact filter, not a second navigation row.
    expect(template).toContain('class="admin-dispatch__filter-select"');
    expect(template).toContain('label="فیلتر SOS"');
    expect(template).not.toContain('admin-dispatch__filter-toggle');
    expect(template).toContain('v-if="adminSos.queueVerified" size="small" variant="tonal"');
    expect(template).toContain("adminSos.visibleRequests.length.toLocaleString('fa-IR')");
    expect(template).toContain(':aria-current="item.id === adminSos.selectedId ? \'true\' : undefined"');
    expect(template).toContain(':aria-pressed="item.id === adminSos.selectedId"');
    expect(template).toContain('@click="toggleQueueRequest(item)"');
    expect(css).toContain('#dispatch-sidebar .dispatch-request-row.v-list-item--active::before { opacity: 0 !important; }');
    const selectedRowStyle = css.slice(css.indexOf('#dispatch-sidebar .dispatch-request-row.v-list-item--active::before {'),
      css.indexOf('#dispatch-sidebar .dispatch-request-row :deep(.v-list-item__prepend)'));
    expect(selectedRowStyle).not.toContain('inset-inline-start: 0;');
    expect(source).toMatch(/function toggleQueueRequest\(item: SosRequestRecord\): void \{[\s\S]*?toggleSosQueueSelection\(adminSos.selectedId, item.id\) === null\)[\s\S]*?adminSos.selectRequest\(null\);[\s\S]*?focusRequest\(item\);/);
    const queue = template.slice(template.indexOf('class="dispatch-request-list"'), template.indexOf('id="dispatch-map-region"'));
    expect(queue).toContain('item.location.isManual');
    expect(queue).toContain('item.photoUrl');
    expect(queue).not.toContain('item.description'); // Full incident description belongs in the selected-request card.
    expect(queue).not.toContain('item.location.lat.toFixed'); // Coordinates live in incident facts and on the map.
    expect(template).toContain('adminSos.selectedRequest.location.lat.toFixed(6)');
    const location = template.slice(template.indexOf('<section id="dispatch-details-03"'),
      template.indexOf('</section>', template.indexOf('<section id="dispatch-details-03"')));
    expect(location).toContain('class="admin-dispatch__location-details" aria-label="نشانی و مختصات حادثه"');
    expect(location).toContain('class="admin-dispatch__address"');
    expect(location).toContain('class="admin-dispatch__location-coordinates"');
    expect(location).not.toContain('<details');
    expect(location).not.toContain('<summary');
    expect(template.indexOf('<section id="dispatch-details-03"')).toBeLessThan(template.indexOf('<dt>زمان ثبت</dt>'));
    expect(css).not.toContain('.admin-dispatch__location-details summary');
    expect(template).toContain('class="admin-dispatch__photo-open"');
    const incident = template.slice(template.indexOf('id="dispatch-incident"'), template.indexOf('id="dispatch-dialog-01"'));
    expect(incident.indexOf('class="admin-dispatch__photo"')).toBeLessThan(incident.indexOf('class="admin-dispatch__sender"'));
    expect(incident).not.toContain('درخواست انتخاب‌شده');
    expect(incident).not.toContain('admin-dispatch__detail-heading');
    expect(incident).not.toContain('incidentLabel(adminSos.selectedRequest.incidentTypeId)');
    expect(incident).not.toContain('dispatch-chip-14');
    expect(incident).not.toContain('dispatch-chip-15');
    expect(template.indexOf('class="admin-dispatch__photo"')).toBeLessThan(template.indexOf('class="admin-dispatch__map-note"'));
    expect(template).toContain('class="admin-dispatch__sender-name"');
    expect(incident).not.toContain('شناسهٔ حساب');
    expect(source).not.toContain('copyRequesterId');
    expect(css).toContain('.admin-dispatch__sender-name { justify-self: start; max-width: 100%; font-size: .88rem;');
    expect(css).toContain('.admin-dispatch__detail-body h3 { margin: 0 0 .2rem; color: var(--bb-color-muted); font-size: .75rem; font-weight: 600; }');
    expect(css).toContain('.admin-dispatch__description { padding: .2rem .1rem .25rem; }');
    expect(css).toContain('.admin-dispatch__incident-panel .admin-dispatch__description { padding: 0 0 .2rem; }');
    expect(css).not.toMatch(/\.admin-dispatch__description\s*\{[^}]*border-bottom:/);
    expect(css).not.toMatch(/\.admin-dispatch__incident-panel \.admin-dispatch__description\s*\{[^}]*border-bottom:/);
    expect(css).toContain('.admin-dispatch__description p { font-size: .8125rem; font-weight: 500; }');
    expect(css).toContain('.admin-dispatch__facts dt { color: var(--bb-color-muted); font-size: .75rem; font-weight: 500; }');
    expect(css).toContain('.admin-dispatch__facts dd { margin: .1rem 0 0; font-size: .8125rem; font-weight: 600; overflow-wrap: anywhere; }');
    expect(template).toContain('lat: {{ adminSos.selectedRequest.location.lat.toFixed(6) }}');
    expect(template).toContain('lng: {{ adminSos.selectedRequest.location.lon.toFixed(6) }}');
    expect(template).toContain('محل حادثه · نشانی تقریبی');
    expect(source).toContain('getAdminUser(userId, auth.accessToken, controller.signal)');
    expect(source).toContain('reversePlace({ lat, lon }, controller.signal)');
    expect(source).toContain('onCleanup(() => { active = false; controller.abort(); });');
    expect(template).toContain('v-model="photoDialogOpen"');
    expect(template).toContain('@click="openPhoto"');
    expect(template).toContain('@click="photoRetryNonce++"');
    expect(source).toContain('photoDialogOpen.value = false;');
    expect(source).toContain('const src = await getSosPhotoSrc(requestId, token);');
    expect(source).toContain('generation !== photoOpenGeneration');
  });

  it("keeps dispatch safety at confirmation while putting instructions in help and optional history behind disclosure", () => {
    expect(template).toContain('id="dispatch-help-dialog" v-model="helpDialogOpen"');
    expect(template).toContain('جست‌وجوی دستی فاصله و تخصص را تأیید نمی‌کند');
    expect(template).toContain('v-model="manualDispatchConfirmation"');
    expect(template).toContain('پیش از ارسال پیشنهاد مأموریت، صلاحیت و دسترسی آن‌ها را بررسی کنید');
    expect(template).toContain('v-else-if="adminSos.nearestError"');
    expect(template).toContain('class="admin-dispatch__submit');
    expect(template).toContain(':key="adminSos.selectedRequest?.id" class="mb-3 pa-3 dispatch-mission-timeline"');
    expect(template).toContain('class="admin-dispatch__followup mb-3"');
    expect(template).toContain(':aria-expanded="showLivePanel"');
    expect(template).toContain('@click="showLivePanel = !showLivePanel"');
    expect(template).toContain('<template v-if="showLivePanel">');
    expect(template).toContain('v-for="mission in activeMissions"');
    expect(template).toContain('@click="loadActiveMissions()"');
    expect(template).toContain("adminSos.selectedRequest.status === 'cancelled_by_rescuer' &&\n              adminSos.urgentReplacement?.sosRequestId !== adminSos.selectedRequest.id");
    expect(source).toContain('showLivePanel.value = false;');
    expect(source).toContain('if (selectedDispatchWarnings.value.length) manualDispatchConfirmation.value = true;');
    expect(template).toContain('@click="testSound"');
    expect(template).toContain('v-if="soundTestError" id="dispatch-notice-01" role="alert"');
    expect(source).toContain('if (!await adminSos.testAlertSound())');
  });

  it("preserves a readable mobile map and full-width actions without an overlapping floating card", () => {
    expect(css).not.toContain('.dispatch-request-row__summary');
    expect(template).toContain('<h3>شرح حادثه</h3>');
    expect(template).toContain('{{ adminSos.selectedRequest.description }}');
    expect(css).toContain('.admin-dispatch__detail-body { display: grid; gap: .75rem;');
    expect(css).toContain('.admin-dispatch__responders { scroll-margin-top: calc(5rem + env(safe-area-inset-top, 0px)); }');
    expect(css).toContain('.admin-dispatch__responders:focus-visible');
    expect(css).toContain('.admin-dispatch__submit :deep(.v-btn) { width: 100%; }');
    expect(css).toContain('.admin-dispatch__photo-caption--with-action { padding-inline-end: 8.2rem; }');
    expect(css).toContain('position: absolute; z-index: 1; inset-inline-end: .45rem; bottom: .25rem;');
    expect(css).toContain('.admin-dispatch__photo-image { display: block; width: 100%; height: 100%; object-fit: cover; }');
    expect(css).toContain('.admin-dispatch__photo-open { position: relative; display: block; width: 100%; min-height: 44px;');
    expect(css).toContain('width: auto; height: auto; object-fit: contain;');
    expect(compileTemplate({ filename: "AdminDispatchView.vue", id: "dispatch-flow", source: template }).errors).toEqual([]);
    expect(compileStyle({ filename: "AdminDispatchView.vue", id: "dispatch-flow", source: css, scoped: true }).errors).toEqual([]);
  });
});
