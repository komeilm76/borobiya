import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileStyle, compileTemplate, parse } from "vue/compiler-sfc";
import { palettes } from "@/styles/tokens";

const source = readFileSync(new URL("./AdminDispatchView.vue", import.meta.url), "utf8");
const { template, styles } = parse(source).descriptor;
const markup = template!.content;
const css = styles[0]!.content;
const responders = markup.slice(markup.indexOf('id="dispatch-list-01"'),
  markup.indexOf('</div>\n          <v-card-text v-else', markup.indexOf('id="dispatch-list-01"')));

const channels = (hex: string) => [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
const mix = (first: number[], second: number[], fraction: number) =>
  first.map((value, index) => value * fraction + second[index]! * (1 - fraction));
const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map((channel) => {
    const v = channel / 255;
    return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  });
  return r! * .2126 + g! * .7152 + b! * .0722;
};
const contrast = (foreground: number[], background: number[]) => {
  const a = luminance(foreground), b = luminance(background);
  return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
};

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
    expect(responders).toContain("responder.distance === null ? 'mdi-map-marker-question-outline' : 'mdi-map-marker-distance'");
    expect(responders).toContain("responder.distance === null ? 'فاصله نامشخص' : formatDistance(responder.distance)");
    expect(responders).toContain('dir="ltr" :title="responder.username">@{{ responder.username }}');
    expect(responders).toContain('icon="mdi-calendar-month-outline"');
    expect(responders).toContain('formatQueueTimestamp(responder.lastActiveAt)');
    expect(responders).toContain('formatTimestamp(responder.lastActiveAt)');
    expect(responders).toContain('icon="mdi-star-outline"');
    expect(responders).toContain("responder.avgRating !== null ? formatResponderRating(responder.avgRating) : 'بدون امتیاز'");
    expect(responders).toContain('پیشنهاد ارسال‌شده');
    expect(css).toContain('border-radius: 999px;');
    expect(css).toContain('font-size: 1rem; font-weight: 800;');
    expect(css).toContain('width: clamp(3.25rem, 18%, 8.5rem);');
    expect(css).toContain('aspect-ratio: 1;');
  });

  it("makes selection immediately recognizable without changing the map tile or card dimensions", () => {
    expect(responders).toContain(":class=\"{ 'dispatch-responder-row--selected': adminSos.selectedResponderIds.includes(responder.userId) }\"");
    expect(responders).toContain(':aria-pressed="adminSos.selectedResponderIds.includes(responder.userId)"');
    expect(responders).not.toContain('dispatch-responder-row__selection');
    expect(css).toContain('border: 2px solid color-mix(in srgb, var(--bb-color-outline) 36%, transparent);');
    expect(css).toContain('border-color: color-mix(in srgb, var(--bb-color-outline) 62%, transparent);');
    expect(css).toContain('#dispatch-sidebar .dispatch-responder-row--selected {\n  border-color: var(--bb-color-primary);');
    expect(css).not.toContain('border: 2px solid var(--bb-color-primary);');
    expect(responders).not.toContain('dispatch-responder-row__chosen');
    expect(responders).not.toContain('mdi-check-bold');
    expect(css).toContain('background: color-mix(in srgb, var(--bb-color-primary) 20%, var(--bb-color-surface));');
    // The contrasting surface, stronger name and uniform outline communicate
    // selection without a second vertical bar beside the right-hand border.
    expect(css).not.toContain('.dispatch-responder-row--selected::before');
    expect(css).toContain('.dispatch-responder-row--selected .dispatch-responder-row__name { font-weight: 800; }');
    expect(css).toContain('.dispatch-responder-row--selected .dispatch-responder-row__badge { background: var(--bb-color-surface); }');
    expect(css).toContain('.dispatch-responder-row:not(.dispatch-responder-row--selected):hover { box-shadow:');
    expect(css).toContain('.dispatch-responder-row--selected .dispatch-responder-row__name { color: ButtonText; }');
    expect(css).toContain('.dispatch-responder-row--selected .dispatch-responder-row__badge { background: ButtonFace; }');
    expect(css).toContain('.dispatch-responder-row__badge :deep(.v-icon) { color: ButtonText; }');
    expect(css).toContain('#dispatch-sidebar .dispatch-responder-row__select:focus-visible {\n  outline: 3px solid');
    expect(css).toContain('.dispatch-responder-row__separator {');
    expect(css).toContain('container: dispatch-responders / inline-size;');
    expect(css).toContain('@container dispatch-responders (max-width: 28rem) {');
    expect(css).toContain('min-height: 24px; padding: .1rem .3rem;');
    expect(css).toContain('.dispatch-responder-row__name { font-size: .875rem; font-weight: 750; }');
    expect(css).toContain('.dispatch-responder-row__map { width: 48px; min-width: 48px; min-height: 48px; }');
    expect(css).toContain('.dispatch-responder-row__map:not(.dispatch-responder-row__map--unavailable) {\n    border-radius: .5rem !important;');
    expect(css).toContain('min-height: 52px; padding: 0;');
    expect(css).toContain('.dispatch-responder-row__profile { display: contents; }');
    expect(css).toContain('@media (forced-colors: active) {\n  #dispatch-sidebar .dispatch-responder-row { border-color: CanvasText; }');
  });

  it("uses one equal inset on every card edge, with no extra selection-button padding", () => {
    const card = css.slice(css.indexOf('#dispatch-sidebar .dispatch-responder-row {'),
      css.indexOf('#dispatch-sidebar .dispatch-responder-row:last-child {'));
    const button = css.slice(css.indexOf('#dispatch-sidebar .dispatch-responder-row__select {'),
      css.indexOf('#dispatch-sidebar .dispatch-responder-row__select:focus-visible {'));
    const compact = css.slice(css.indexOf('@container dispatch-responders (max-width: 28rem) {'),
      css.indexOf('@container dispatch-responders (max-width: 19rem) {'));
    expect(card).toContain('margin-bottom: .4rem; padding: .5rem;');
    expect(button).toContain('min-height: 60px; padding: 0;');
    expect(compact).toContain('.dispatch-responder-row { gap: .35rem; padding: .4rem; border-radius: 1rem; }');
    expect(compact).toContain('min-height: 52px; padding: 0;');
    expect(card).not.toContain('padding-inline:');
  });

  it("aligns the username and date by the map instead of wedging the name against the pills", () => {
    expect(css).toContain('display: flex; align-items: center; justify-content: flex-end;\n  gap: .3rem; min-width: 0;');
    expect(css).toContain('display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: .2rem .4rem;');
    expect(css).toContain('display: inline-flex; align-items: center; flex-direction: row-reverse;');
    expect(responders.indexOf('class="dispatch-responder-row__rating"')).toBeLessThan(
      responders.indexOf('class="dispatch-responder-row__activity"'));
    expect(css).toContain('min-width: 0; overflow: hidden; text-overflow: ellipsis;');
    expect(responders).toContain('dir="ltr" :title="responder.username">@{{ responder.username }}');
  });

  it("gives date and rating one shared row across the narrow rail, with neither value hidden", () => {
    const narrow = css.slice(css.indexOf('@container dispatch-responders (max-width: 28rem) {'),
      css.indexOf('@media (forced-colors: active) {', css.indexOf('@container dispatch-responders (max-width: 28rem) {')));
    expect(narrow).toContain('display: grid; grid-template-columns: 6.5rem minmax(0, 1fr);');
    expect(narrow).toContain('.dispatch-responder-row__profile { display: contents; }');
    expect(narrow).toContain('grid-column: 2; grid-row: 1; align-self: start; margin-block-start: .4rem;');
    expect(narrow).toContain('grid-column: 1 / -1; grid-row: 2; justify-content: flex-end;');
    expect(narrow).toContain('margin-block-start: -1.25rem;');
    expect(narrow).toContain('flex-wrap: nowrap; gap: .2rem; width: 100%; white-space: nowrap;');
    expect(css).toContain('@container dispatch-responders (max-width: 19rem) {\n  #dispatch-sidebar .dispatch-responder-row__meta { margin-block-start: 0; }');
    expect(narrow).toContain('.dispatch-responder-row__proposed { grid-column: 1 / -1; grid-row: 3; }');
    expect(narrow).not.toContain('flex-wrap: wrap;');
    expect(responders).toContain('icon="mdi-calendar-month-outline"');
    expect(responders).toContain('icon="mdi-star-outline"');
  });

  it("keeps the same readable text hierarchy in both selection states and themes", () => {
    expect(css).toContain('border: 0; border-radius: .85rem; background: transparent; color: var(--bb-color-text);');
    expect(css).toContain('min-width: 0; color: color-mix(in srgb, var(--bb-color-text) 50%, var(--bb-color-muted));\n  font-size: .75rem;');
    expect(css).toContain('color: var(--bb-color-text); font-size: var(--dispatch-badge-font-size, .8rem);');
    expect(css).toContain('.dispatch-responder-row__distance { --dispatch-badge-font-size: .75rem; }');
    expect(css).toContain('font-size: var(--dispatch-badge-font-size, .8rem); }'); // compact pill
    expect(css).not.toContain('.dispatch-responder-row--selected .dispatch-responder-row__meta {');
    for (const palette of [palettes.light, palettes.dark]) {
      const surface = channels(palette.surface), primary = channels(palette.primary);
      const text = channels(palette.text), muted = channels(palette.muted);
      const error = channels(palette.error), inset = channels(palette.inset);
      const selected = mix(primary, surface, .2);
      const badge = mix(primary, surface, .08);
      const meta = mix(text, muted, .5);
      for (const background of [surface, selected]) {
        expect(contrast(text, background)).toBeGreaterThanOrEqual(6.5); // name, selected or not
        expect(contrast(meta, background)).toBeGreaterThanOrEqual(5); // date and rating
      }
      for (const background of [badge, surface]) { // normal and selected pill surfaces
        for (const foreground of [primary, text, error]) {
          expect(contrast(foreground, background)).toBeGreaterThanOrEqual(4.5);
        }
      }
      expect(contrast(muted, inset)).toBeGreaterThanOrEqual(4.5); // unavailable-map avatar
    }
  });

  it("keeps every small badge legible in light and dark themes, including unknown distance", () => {
    const badge = css.slice(css.indexOf('#dispatch-sidebar .dispatch-responder-row__badge {'),
      css.indexOf('#dispatch-sidebar .dispatch-responder-row__badge :deep'));
    const proposed = css.slice(css.indexOf('#dispatch-sidebar .dispatch-responder-row__proposed {'),
      css.indexOf('#dispatch-sidebar .dispatch-responder-row__map {'));
    const paleTint = 'background: color-mix(in srgb, var(--bb-color-primary) 8%, var(--bb-color-surface));';
    expect(badge).toContain(paleTint);
    expect(badge).toContain('color: var(--bb-color-text);');
    expect(css).toContain('.dispatch-responder-row__badge :deep(.v-icon) { flex: none; color: var(--bb-color-primary); }');
    expect(css).toContain('.dispatch-responder-row__distance--unknown :deep(.v-icon) { color: var(--bb-color-error); }');
    expect(proposed).toContain(paleTint);
    for (const palette of [palettes.light, palettes.dark]) {
      const primary = channels(palette.primary), surface = channels(palette.surface);
      const background = primary.map((value, index) => value * .08 + surface[index]! * .92);
      expect(contrast(primary, background)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(channels(palette.error), background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("reveals a nearby point on compact screens instead of leaving it behind the expanded sheet", () => {
    const focus = source.slice(source.indexOf('function focusNearbyResponder(userId: string): void {'),
      source.indexOf('function focusResponders(): void {'));
    expect(focus).toContain('if (!position || !mapReady.value || !map) return;');
    expect(focus).toContain('if (compactDispatch.value) {\n    collapseSheetForIncident();');
    expect(focus).toContain('incidentExpanded.value = false;');
    expect(focus).toContain('map.flyTo({ center: position, offset: dispatchFocusOffset(), zoom:');
    expect(focus).toContain('document.getElementById("dispatch-canvas-01")?.focus({ preventScroll: true });');
    expect(focus).not.toContain('toggleResponderSelection');
  });

  it("keeps selection and map focus as independent accessible controls; manual results never get a false map action", () => {
    expect(responders).toContain('class="responder-list" role="group"');
    expect(responders).toContain('type="button" class="dispatch-responder-row__select"');
    expect(responders).toContain(":aria-label=\"`${adminSos.selectedResponderIds.includes(responder.userId) ? 'لغو انتخاب' : 'انتخاب'} امدادگر ${responder.username} برای اعزام`\"");
    expect(responders).toContain('@click="adminSos.toggleResponderSelection(responder.userId)"');
    expect(responders).toContain('!adminSos.responderSearch && nearbyFeatures.features.some((feature) => feature.id === responder.userId)');
    expect(responders).toContain('icon="mdi-map-marker-radius-outline" variant="tonal" color="primary"');
    expect(responders).toContain(':disabled="!mapReady" aria-controls="dispatch-map"');
    expect(responders).toContain("mapReady ? `نمایش آخرین موقعیت ثبت‌شدهٔ ${responder.username} روی نقشه` : 'نقشه در حال بارگذاری است'");
    expect(responders).toContain('@click="focusNearbyResponder(responder.userId)"');
    expect(source).toContain('const mapReady = ref(false);');
    expect(source).toContain('mapReady.value = true;');
    expect(source).toContain('mapReady.value = false;');
    expect(responders).toContain('v-else class="dispatch-responder-row__map dispatch-responder-row__map--unavailable" role="img"');
    expect(responders).toContain("adminSos.responderSearch ? 'نماد امدادگر؛ موقعیت نقشه در جست‌وجوی دستی تأیید نشده است' : 'نماد امدادگر؛ موقعیت قابل نمایش روی نقشه در دسترس نیست'");
    expect(responders).toContain("adminSos.responderSearch ? 'جست‌وجوی دستی موقعیت نقشه را تأیید نمی‌کند' : 'موقعیت قابل نمایش روی نقشه در دسترس نیست'");
    expect(responders).toContain(':icon="responderIconName(responder.responderIcon)" size="28" aria-hidden="true"');
    expect(css).toContain('.dispatch-responder-row__map--unavailable {\n  border-radius: 50%; color: var(--bb-color-muted);\n  background: var(--bb-color-inset); cursor: default;');
    expect(responders.indexOf('</button>')).toBeLessThan(responders.indexOf('class="dispatch-responder-row__map"'));
    expect(css).toContain('#dispatch-sidebar .dispatch-responder-row__map:focus-visible {\n  outline: 3px solid');
    expect(markup).toContain('v-if="hiddenSelectedResponderIds.length"');
    expect(source).toContain('!adminSos.nearestResponders.some((responder) => responder.userId === id)');
    expect(markup).toContain('@click:close="removeHiddenResponderSelection(id)"');
    expect(markup).toContain(':close-label="`لغو انتخاب ${adminSos.selectedResponderNames[id] ?? id}`"');
    const remove = source.slice(source.indexOf('function removeHiddenResponderSelection(id: string): void {'),
      source.indexOf('watch(() => adminSos.selectedId, () => {'));
    expect(remove).toContain('nextHiddenResponderFocusId(hiddenSelectedResponderIds.value, id)');
    expect(remove).toContain('adminSos.toggleResponderSelection(id);');
    expect(remove).toContain('if (!compactDispatch.value || adminSos.selectedId !== requestId) return;');
    expect(remove).toContain('if (!compactDispatch.value) return;');
    expect(remove).toContain('hiddenSelectedResponderIds.value.includes(nextId)');
    expect(remove).toContain('querySelector<HTMLButtonElement>(".v-chip__close")');
    expect(remove).toContain('nextClose.focus({ preventScroll: true });\n      return;');
    expect(remove).toContain('document.getElementById("dispatch-responders")?.focus({ preventScroll: true });');
    expect(compileTemplate({ filename: "AdminDispatchView.vue", id: "reference-responders", source: markup }).errors).toEqual([]);
    expect(compileStyle({ filename: "AdminDispatchView.vue", id: "reference-responders", scoped: true, source: css }).errors).toEqual([]);
  });
});
