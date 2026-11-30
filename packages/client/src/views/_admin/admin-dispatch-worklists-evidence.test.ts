import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileStyle, compileTemplate, parse } from "vue/compiler-sfc";

const source = readFileSync(new URL("./AdminDispatchView.vue", import.meta.url), "utf8");
const { template, styles } = parse(source).descriptor;
const markup = template!.content;
const css = styles[0]!.content;

describe("dispatch worklists and incident evidence", () => {
  it("fills the selected SOS preview, with a full-image action over its bottom edge", () => {
    const photo = markup.slice(markup.indexOf('<section v-if="adminSos.selectedRequest.photoUrl" class="admin-dispatch__photo"'),
      markup.indexOf('</section>', markup.indexOf('<section v-if="adminSos.selectedRequest.photoUrl" class="admin-dispatch__photo"')));
    expect(photo).toContain('class="admin-dispatch__photo" aria-label="تصویر پیوست حادثه"');
    expect(photo).not.toContain('admin-dispatch__photo-heading');
    expect(photo).not.toContain('برای بررسی جزئیات، تصویر را در اندازهٔ کامل ببینید.');
    expect(photo).not.toContain('mdi-image-multiple-outline');
    expect(photo).toContain('class="admin-dispatch__photo-preview"');
    expect(photo).toContain('class="admin-dispatch__photo-caption"');
    expect(photo).toContain("photoOpenLoading ? 'در حال باز کردن تصویر…' : 'نمایش کامل تصویر حادثه'");
    expect(photo).toContain('aria-label="نمایش کامل تصویر حادثه"');
    expect(photo).toContain('@click="openPhoto"');
    expect(photo).not.toContain('mdi-arrow-top-left');
    const imageButton = photo.slice(photo.indexOf('<button id="dispatch-button-03"'), photo.indexOf('</button>') + '</button>'.length);
    expect(imageButton).not.toContain('انتخاب و اعزام'); // No nested interactive controls.
    expect(photo.indexOf('id="dispatch-action-22"')).toBeGreaterThan(photo.indexOf('</button>'));
    expect(photo).toContain('v-if="compactDispatch" id="dispatch-action-22" class="admin-dispatch__photo-dispatch"');
    expect(photo).toContain('rounded="lg" size="small" density="compact"');
    expect(photo).toContain('aria-controls="dispatch-responders" @click="focusResponders"');
    expect(markup).toMatch(/<\/section>\s*<div v-else-if="compactDispatch" class="admin-dispatch__photo-fallback">\s*<v-btn id="dispatch-action-31"/);
    expect(markup).not.toContain('admin-dispatch__next');
    expect(photo).toContain('photoLoading ? "در حال دریافت تصویر حادثه…"');
    expect(photo).toContain('@click="photoRetryNonce++"');
    expect(css).toContain('.admin-dispatch__photo-image { display: block; width: 100%; height: 100%; object-fit: cover; }');
    expect(css).toMatch(/\.admin-dispatch__photo-dialog img \{[^}]*object-fit: contain; \}/);
    expect(css).toContain('.admin-dispatch__photo-preview { display: grid; grid-template-rows: minmax(0, 1fr); place-items: center;');
    const photoButton = css.slice(css.indexOf('.admin-dispatch__photo-open {'), css.indexOf('.admin-dispatch__photo-open:disabled {'));
    expect(photoButton).toContain('position: relative; display: block; width: 100%; min-height: 44px;');
    expect(photoButton).toContain('padding: 0; overflow: hidden; border: 0;');
    expect(photoButton).toContain('box-shadow: var(--bb-shadow-surface);');
    expect(css).not.toContain(':global(:root.dark .admin-dispatch__photo-open)');
    expect(photoButton).not.toContain('border-color:');
    expect(photoButton).not.toContain('.admin-dispatch__photo-open:hover {');
    expect(css).toContain('.admin-dispatch__photo-open:focus-visible,'); // Keyboard focus still has a visible outline.
    expect(css).toContain('.admin-dispatch__photo-caption { position: absolute; inset-inline: 0; bottom: 0;');
    expect(css).toContain('display: flex; align-items: center; justify-content: space-between;');
    expect(css).toContain('min-height: 44px; padding: .4rem .7rem; color: var(--bb-color-primary);');
    expect(css).toContain('background: rgba(var(--v-theme-surface), .68); font-size: .8rem;');
    expect(css).toContain('.admin-dispatch__photo-caption--with-action { padding-inline-end: 7rem; }');
    expect(css).toContain('.admin-dispatch__photo-frame--preview > .admin-dispatch__photo-dispatch {');
    expect(css).toContain('inset-inline-end: .35rem; bottom: .35rem;');
    expect(css).toContain('.admin-dispatch__photo-frame--preview > .admin-dispatch__photo-dispatch::after {');
    expect(css).toContain('width: auto; height: auto;\n  inset-block: -.35rem; inset-inline: -.2rem;');
    expect(css).toContain('pointer-events: auto; border: 0; opacity: 0;');
    expect(css).toContain('.admin-dispatch__photo-fallback { display: flex;');
    expect(css).toContain('flex: none; min-width: 0; min-height: 34px; height: 34px; padding-inline: .35rem;');
    expect(css).not.toContain('.admin-dispatch__photo-frame > .admin-dispatch__photo-dispatch { min-height: 44px;');
    expect(css).not.toContain('.admin-dispatch__photo-heading {');
    expect(css).not.toContain('linear-gradient(transparent, rgba(0, 0, 0, .75))');
    expect(markup).toContain('class="admin-dispatch__photo-dialog-heading"');
    expect(source).toContain('Photo access URLs expire after 60 seconds. Issue a fresh URL for the full image.');
  });

  it("makes SOS priority, status and photographic evidence legible without changing triage selection", () => {
    const queue = markup.slice(markup.indexOf('id="dispatch-list-02"'), markup.indexOf('</v-list>', markup.indexOf('id="dispatch-list-02"')));
    expect(queue).toContain('@click="toggleQueueRequest(item)"');
    expect(queue).toContain(':aria-pressed="item.id === adminSos.selectedId"');
    expect(queue).toContain('class="dispatch-request-row__marker"');
    expect(queue).toContain('role="img" :aria-label="`اولویت: ${severityMeta(item.severity).label}`"');
    expect(queue).not.toContain('dispatch-chip-13');
    expect(queue).not.toContain('dispatch-request-row__priority');
    expect(queue).toContain('dispatch-request-row__status');
    expect(queue).toContain('class="dispatch-request-row__attachment" role="img"');
    expect(queue).toContain('title="تصویر پیوست حادثه؛ برای بررسی درخواست را انتخاب کنید"');
    expect(css).toContain('#dispatch-sidebar .dispatch-request-row {\n  min-height: 68px;');
    expect(css).toContain('#dispatch-sidebar .dispatch-request-row.v-list-item--active {\n  border-color: var(--bb-color-primary);');
  });

  it("places the static priority dot at the left end of the SOS title line and the icon-only image before its date", () => {
    const queue = markup.slice(markup.indexOf('id="dispatch-list-02"'),
      markup.indexOf('</v-list>', markup.indexOf('id="dispatch-list-02"')));
    const title = queue.slice(queue.indexOf('<v-list-item-title'), queue.indexOf('</v-list-item-title>'));
    expect(queue).not.toContain('<template #prepend>');
    expect(title.indexOf('class="dispatch-request-row__marker"')).toBeGreaterThan(0);
    expect(title.indexOf('class="dispatch-request-row__marker"')).toBeGreaterThan(title.indexOf('class="dispatch-request-row__name"'));
    expect(title).toContain('role="img" :aria-label="`اولویت: ${severityMeta(item.severity).label}`"');
    expect(css).toContain('width: 9px; height: 9px; margin-inline-start: auto;');
    expect(css).toContain('.dispatch-request-row__name { flex: 1 1 auto; min-width: 0;');
    expect(title).not.toContain('pulse-indicator');
    expect(queue).not.toContain('dispatch-request-row--replacement');
    expect(css).not.toContain('.pulse-indicator');
    expect(css).not.toContain('@keyframes sos-pulse');
    expect(css).not.toContain('.dispatch-request-row--replacement .dispatch-request-row__marker');
    expect(css).toContain('border-radius: 50%; background: var(--sos-priority-accent);');
    expect(source).toContain('id: SOS_PULSE_LAYER_ID'); // Map alerts still pulse; only queue dots are static.
    expect(css).not.toContain('.dispatch-request-row :deep(.v-list-item__prepend)');
    expect(css).toContain('display: flex; align-items: center; gap: .35rem !important;\n  white-space: normal; min-width: 0;');
    const meta = queue.slice(queue.indexOf('class="dispatch-request-row__meta'), queue.indexOf('</div>', queue.indexOf('class="dispatch-request-row__meta')));
    const image = meta.indexOf('class="dispatch-request-row__attachment"');
    expect(image).toBeGreaterThan(0);
    expect(image).toBeLessThan(meta.indexOf('<time :datetime="item.createdAt"'));
    expect(meta).toMatch(/icon="mdi-image-outline" size="16" aria-hidden="true" \/>\s*<\/span>/);
    expect(meta).toContain('aria-label="تصویر پیوست"');
    expect(css).toContain('justify-content: center; min-width: 26px; min-height: 26px;');
  });

  it("keeps multi-selection visible without duplicating incident photo controls in the responder list", () => {
    const responders = markup.slice(markup.indexOf('id="dispatch-responders" tabindex="-1"'),
      markup.indexOf('</section>', markup.indexOf('id="dispatch-responders" tabindex="-1"')));
    expect(responders).not.toContain('admin-dispatch__responder-evidence');
    expect(responders).not.toContain('تصویر پیوست این حادثه در دسترس است');
    expect(responders).not.toContain('photoOpenError');
    expect(markup).toContain('<p v-if="photoOpenError" class="admin-dispatch__photo-error" role="alert">');
    expect(css).not.toContain('.admin-dispatch__responder-evidence');
    expect(responders).toContain('class="dispatch-responder-row__badges"');
    expect(responders).toContain('class="dispatch-responder-row__profile"');
    expect(responders).toContain(':aria-pressed="adminSos.selectedResponderIds.includes(responder.userId)"');
    expect(responders).toContain('@click="adminSos.toggleResponderSelection(responder.userId)"');
    expect(responders).toContain('class="dispatch-responder-row__map"');
    expect(css).toContain('#dispatch-sidebar .dispatch-responder-row__select {\n  display: flex;');
    expect(css).toContain('#dispatch-sidebar .dispatch-responder-row--selected {\n  border-color: var(--bb-color-primary);');
    expect(markup).toContain('id="dispatch-button-03" v-if="photoSrc" type="button" class="admin-dispatch__photo-open"');
    expect(compileTemplate({ filename: "AdminDispatchView.vue", id: "evidence", source: markup }).errors).toEqual([]);
    expect(compileStyle({ filename: "AdminDispatchView.vue", id: "evidence", scoped: true, source: css }).errors).toEqual([]);
  });
});
