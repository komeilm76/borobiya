import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileStyle, compileTemplate, parse } from "vue/compiler-sfc";

const source = readFileSync(new URL("./AdminDispatchView.vue", import.meta.url), "utf8");
const { template, styles } = parse(source).descriptor;
const markup = template!.content;
const css = styles[0]!.content;
const responders = markup.slice(markup.indexOf('id="dispatch-list-01"'),
  markup.indexOf('</div>\n          <v-card-text v-else', markup.indexOf('id="dispatch-list-01"')));

describe("reference-inspired nearby responder cards", () => {
  it("places two soft information pills on the right, name and details in the middle, and a map tile on the left", () => {
    const badges = responders.indexOf('class="dispatch-responder-row__badges"');
    const profile = responders.indexOf('class="dispatch-responder-row__profile"');
    const map = responders.indexOf('class="dispatch-responder-row__map"');
    expect(badges).toBeGreaterThan(0);
    expect(profile).toBeGreaterThan(badges);
    expect(map).toBeGreaterThan(profile);
    expect(responders).toContain('class="dispatch-responder-row__badge dispatch-responder-row__specialty"');
    expect(responders).toContain(':icon="responderIconName(responder.responderIcon)" size="20"');
    expect(responders).toContain("responder.categoryName ?? 'تخصص مرتبط ثبت نشده'");
    expect(responders).toContain('class="dispatch-responder-row__badge dispatch-responder-row__distance"');
    expect(responders).toContain("responder.distance === null ? 'فاصله نامشخص' : formatDistance(responder.distance)");
    expect(responders).toContain('dir="ltr" :title="responder.username">@{{ responder.username }}');
    expect(responders).toContain('icon="mdi-calendar-month-outline"');
    expect(responders).toContain('formatQueueTimestamp(responder.lastActiveAt)');
    expect(responders).toContain('formatTimestamp(responder.lastActiveAt)');
    expect(responders).toContain('icon="mdi-star-outline"');
    expect(responders).toContain("responder.avgRating !== null ? responder.avgRating.toFixed(1) : 'بدون امتیاز'");
    expect(responders).toContain('پیشنهاد ارسال‌شده');
    expect(css).toContain('border-radius: 999px;');
    expect(css).toContain('font-size: 1rem; font-weight: 800;');
    expect(css).toContain('width: clamp(3.25rem, 18%, 8.5rem);');
    expect(css).toContain('aspect-ratio: 1;');
  });

  it("distinguishes the selected design with a teal outline and tint, without changing the map tile", () => {
    expect(responders).toContain(":class=\"{ 'dispatch-responder-row--selected': adminSos.selectedResponderIds.includes(responder.userId) }\"");
    expect(responders).toContain(':aria-pressed="adminSos.selectedResponderIds.includes(responder.userId)"');
    expect(responders).not.toContain('dispatch-responder-row__selection');
    expect(css).toContain('border: 2px solid color-mix(in srgb, var(--bb-color-outline) 62%, transparent);');
    expect(css).toContain('#dispatch-sidebar .dispatch-responder-row--selected {\n  border-color: var(--bb-color-primary);');
    expect(css).not.toContain('border: 2px solid var(--bb-color-primary);');
    expect(css).toContain('background: color-mix(in srgb, var(--bb-color-primary) 5%, var(--bb-color-surface));');
    expect(css).toContain('#dispatch-sidebar .dispatch-responder-row__select:focus-visible {\n  outline: 3px solid');
    expect(css).toContain('.dispatch-responder-row__separator {');
    expect(css).toContain('container: dispatch-responders / inline-size;');
    expect(css).toContain('@container dispatch-responders (max-width: 21rem) {');
    expect(css).toContain('min-height: 26px; padding: .15rem .3rem;');
    expect(css).toContain('.dispatch-responder-row__name { font-size: .875rem; font-weight: 750; }');
    expect(css).toContain('.dispatch-responder-row__map { width: 44px; min-width: 44px; min-height: 44px; }');
    expect(css).toContain('min-height: 52px; padding: 0;');
    expect(css).toContain('.dispatch-responder-row__meta { flex-wrap: nowrap;');
    expect(css).toContain('.dispatch-responder-row__profile { gap: .1rem; }');
    expect(css).toContain('.dispatch-responder-row__rating--unrated :deep(.v-icon) { display: none; }');
    expect(responders).toContain(":class=\"{ 'dispatch-responder-row__rating--unrated': responder.avgRating === null }\"");
    expect(css).toContain('@media (forced-colors: active) {\n  #dispatch-sidebar .dispatch-responder-row { border-color: CanvasText; }');
  });

  it("keeps selection and map focus as independent accessible controls; manual results never get a false map action", () => {
    expect(responders).toContain('class="responder-list" role="group"');
    expect(responders).toContain('type="button" class="dispatch-responder-row__select"');
    expect(responders).toContain(":aria-label=\"`${adminSos.selectedResponderIds.includes(responder.userId) ? 'لغو انتخاب' : 'انتخاب'} امدادگر ${responder.username} برای اعزام`\"");
    expect(responders).toContain('@click="adminSos.toggleResponderSelection(responder.userId)"');
    expect(responders).toContain('!adminSos.responderSearch && nearbyFeatures.features.some((feature) => feature.id === responder.userId)');
    expect(responders).toContain('icon="mdi-map-marker-radius-outline" variant="tonal" color="primary"');
    expect(responders).toContain(':aria-label="`نمایش آخرین موقعیت ثبت‌شدهٔ ${responder.username} روی نقشه`"');
    expect(responders).toContain('@click="focusNearbyResponder(responder.userId)"');
    expect(responders).toContain('v-else class="dispatch-responder-row__map dispatch-responder-row__map--unavailable" aria-hidden="true"');
    expect(responders.indexOf('</button>')).toBeLessThan(responders.indexOf('class="dispatch-responder-row__map"'));
    expect(css).toContain('#dispatch-sidebar .dispatch-responder-row__map:focus-visible {\n  outline: 3px solid');
    expect(markup).toContain('v-if="hiddenSelectedResponderIds.length"');
    expect(source).toContain('!adminSos.nearestResponders.some((responder) => responder.userId === id)');
    expect(markup).toContain('@click:close="adminSos.toggleResponderSelection(id)"');
    expect(compileTemplate({ filename: "AdminDispatchView.vue", id: "reference-responders", source: markup }).errors).toEqual([]);
    expect(compileStyle({ filename: "AdminDispatchView.vue", id: "reference-responders", scoped: true, source: css }).errors).toEqual([]);
  });
});
