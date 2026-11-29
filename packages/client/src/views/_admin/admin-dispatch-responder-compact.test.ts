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
const requests = markup.slice(markup.indexOf('id="dispatch-list-02"'),
  markup.indexOf('</v-list>', markup.indexOf('id="dispatch-list-02"')));

describe("compact SOS and nearby responder worklists", () => {
  it("keeps the SOS shape and gives responders a compact card with no right stripe or nested checkbox control", () => {
    expect(requests).toContain('class="dispatch-request-row" rounded="lg"');
    expect(responders).toContain('class="dispatch-responder-row"');
    expect(responders).not.toContain('v-checkbox-btn');
    expect(responders).not.toContain('<v-list-item');
    expect(css).toContain('#dispatch-sidebar .dispatch-request-row__marker {\n  display: block; flex: none; width: 9px; height: 9px;');
    expect(css).not.toContain('.dispatch-request-row__priority');
    expect(css).toMatch(/#dispatch-sidebar \.dispatch-request-row \{[\s\S]*?border-radius: var\(--bb-radius-nested, 16px\) !important; background: var\(--bb-color-inset\);/);
    const row = css.slice(css.indexOf('#dispatch-sidebar .dispatch-responder-row {'),
      css.indexOf('#dispatch-sidebar .dispatch-responder-row:last-child'));
    expect(row).toContain('min-height: 0; margin-bottom: .25rem; padding: 0;');
    expect(row).toContain('border-radius: .75rem; background: var(--bb-color-inset);');
    expect(row).not.toContain('::before');
    expect(css).not.toContain('.dispatch-responder-row.v-list-item--active::before');
    expect(css).toContain('#dispatch-sidebar .dispatch-responder-row--selected {');
    expect(css).toContain('box-shadow: 0 2px 7px rgba(14, 42, 45, .12);');
  });

  it("puts identity and distance above specialty, rating and activity without hiding caveats", () => {
    const title = responders.indexOf('class="dispatch-responder-row__title"');
    const meta = responders.indexOf('class="dispatch-responder-row__meta"');
    expect(title).toBeGreaterThan(0);
    expect(meta).toBeGreaterThan(title);
    expect(responders).toContain('dir="ltr" :title="responder.username">@{{ responder.username }}');
    expect(responders).toContain("responder.distance === null ? 'فاصله نامشخص' : formatDistance(responder.distance)");
    expect(responders).toContain("responder.categoryName ?? 'تخصص مرتبط ثبت نشده'");
    expect(responders).toContain('<span class="sr-only">تخصص:</span>');
    expect(responders).toContain("responder.avgRating !== null ? responder.avgRating.toFixed(1) : 'بدون امتیاز'");
    expect(responders).toContain('<span v-if="responder.avgRating !== null" class="sr-only">امتیاز از ۵:</span>');
    expect(responders).toContain('formatQueueTimestamp(responder.lastActiveAt)');
    expect(responders).toContain('formatTimestamp(responder.lastActiveAt)');
    expect(responders).toContain('پیشنهاد ارسال‌شده');
    expect(css).toContain('min-height: 48px; padding: .3rem .5rem;');
    expect(css).toContain('text-overflow: ellipsis; white-space: nowrap; font-weight: 700;');
    expect(css).toContain('#dispatch-sidebar .dispatch-responder-row__specialty--missing { color: var(--bb-color-error); }');
  });

  it("shows a chosen profile icon until selection replaces it with a high-contrast check", () => {
    const indicator = responders.slice(responders.indexOf('class="dispatch-responder-row__selection"'),
      responders.indexOf('</span>', responders.indexOf('class="dispatch-responder-row__selection"')));
    expect(indicator).toContain('aria-hidden="true"');
    expect(indicator).toContain("? 'mdi-check-bold' : responderIconName(responder.responderIcon)");
    expect(indicator).toContain('size="17"');
    expect(responders).toContain('class="dispatch-responder-row__profile"');
    expect(responders).toContain('`dispatch-specialty-${responder.userId}`');
    expect(indicator).not.toContain('mdi-plus');
    expect(responders).toContain(':aria-pressed="adminSos.selectedResponderIds.includes(responder.userId)"');
    expect(css).toContain('width: 1.65rem; height: 1.65rem;');
    expect(css).toContain('min-height: 58px; padding: .32rem');
    expect(css).toContain('min-height: 20px; padding-inline: .3rem;');
    expect(css).toContain('border: 1px solid color-mix(in srgb, var(--bb-color-primary) 32%, transparent);');
    expect(css).toContain('.dispatch-responder-row__selection :deep(.v-icon) { color: inherit; }');
    expect(css).toContain('background: var(--bb-color-primary);\n  color: var(--bb-color-onPrimary);');
    expect(css).toContain('.dispatch-responder-row__select:hover .dispatch-responder-row__selection {');
    expect(css).toContain('.dispatch-responder-row__select:focus-visible {\n  outline: 3px solid');
    expect(css).toContain('border-color: Highlight; background: Highlight; color: HighlightText; box-shadow: none;');
    expect(css).toContain('#dispatch-sidebar .dispatch-responder-row__selection { transition: none; }');
    const luminance = (hex: string) => {
      const channels = [1, 3, 5].map((index) => {
        const value = parseInt(hex.slice(index, index + 2), 16) / 255;
        return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
      });
      return channels[0]! * .2126 + channels[1]! * .7152 + channels[2]! * .0722;
    };
    for (const palette of [palettes.light, palettes.dark]) {
      const a = luminance(palette.primary);
      const b = luminance(palette.onPrimary);
      expect((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("gives the last-known-location action a labelled, keyboard-accessible button treatment", () => {
    const map = responders.slice(responders.indexOf('class="dispatch-responder-row__map"'),
      responders.indexOf('/>', responders.indexOf('class="dispatch-responder-row__map"')));
    expect(responders.indexOf('</button>')).toBeLessThan(responders.indexOf('class="dispatch-responder-row__map"'));
    expect(map).toContain('variant="tonal" color="primary" size="small"');
    expect(map).toContain('aria-label="`نمایش آخرین موقعیت ثبت‌شدهٔ ${responder.username} روی نقشه`"');
    expect(map).toContain('title="`نمایش آخرین موقعیت ${responder.username} روی نقشه`"');
    expect(map).toContain('icon="mdi-map-marker-radius-outline" variant="tonal"');
    expect(map).not.toContain('<span>نقشه</span>');
    expect(css).toContain('width: 40px; min-width: 40px; height: 40px; min-height: 40px;');
    expect(css).toContain('border: 1px solid color-mix(in srgb, var(--bb-color-primary) 35%, transparent);');
    expect(css).toContain('#dispatch-sidebar .dispatch-responder-row__map:focus-visible {\n  outline: 3px solid');
    expect(css).toContain('border-color: ButtonText; background: ButtonFace; color: ButtonText;');
  });

  it("makes each row a multi-select pressed button and keeps map and hidden selections independent", () => {
    expect(responders).toContain('class="responder-list" role="group"');
    expect(responders).toContain('type="button" class="dispatch-responder-row__select"');
    expect(responders).toContain(':aria-pressed="adminSos.selectedResponderIds.includes(responder.userId)"');
    expect(responders).toContain(':aria-describedby="`dispatch-specialty-${responder.userId} dispatch-meta-${responder.userId}`"');
    expect(responders).toContain("'لغو انتخاب' : 'انتخاب'");
    expect(responders).toContain('@click="adminSos.toggleResponderSelection(responder.userId)"');
    expect(responders).toContain('class="dispatch-responder-row__map"');
    expect(responders).toContain("!adminSos.responderSearch && nearbyFeatures.features.some((feature) => feature.id === responder.userId)");
    expect(responders).toContain('@click="focusNearbyResponder(responder.userId)"');
    expect(markup).toContain('v-if="hiddenSelectedResponderIds.length"');
    expect(source).toContain('!adminSos.nearestResponders.some((responder) => responder.userId === id)');
    expect(markup).toContain('@click:close="adminSos.toggleResponderSelection(id)"');
    expect(markup.slice(markup.indexOf('id="dispatch-nearby"'), markup.indexOf('id="dispatch-map-region"')))
      .not.toContain('جست‌وجوی دستی فاصله و تخصص را تأیید نمی‌کند');
    expect(markup).toContain('id="dispatch-help-dialog" v-model="helpDialogOpen"');
    expect(compileTemplate({ filename: "AdminDispatchView.vue", id: "compact-responders", source: markup }).errors).toEqual([]);
    expect(compileStyle({ filename: "AdminDispatchView.vue", id: "compact-responders", scoped: true, source: css }).errors).toEqual([]);
  });
});
