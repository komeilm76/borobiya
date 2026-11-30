import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileStyle, compileTemplate, parse } from "vue/compiler-sfc";

const source = readFileSync(new URL("./AdminDispatchView.vue", import.meta.url), "utf8");
const { template, styles } = parse(source).descriptor;
const markup = template!.content;
const css = styles[0]!.content;

describe("nearby responder lookup error", () => {
  it("keeps the rate-limit message and retry together without taking the result area's height", () => {
    const alert = markup.slice(markup.indexOf('id="dispatch-notice-06"'), markup.indexOf('</v-alert>', markup.indexOf('id="dispatch-notice-06"')));
    expect(alert).toContain('v-else-if="adminSos.nearestError"');
    expect(alert).toContain('class="admin-dispatch__nearest-error ma-4"');
    expect(alert).toContain('role="alert"');
    expect(alert).toContain('<p>{{ adminSos.nearestError }}</p>');
    expect(alert).toContain('id="dispatch-action-14"');
    expect(alert).toContain('@click="adminSos.loadNearestResponders()"');
    expect(alert).not.toContain('<template #append>'); // Reserve the full text width on narrow screens.

    const rule = css.slice(css.indexOf('#dispatch-sidebar .admin-dispatch__responders > :deep(.admin-dispatch__nearest-error) {'));
    expect(rule).toMatch(/flex: 0 0 auto;[^}]*padding: \.65rem \.75rem;/);
    expect(css).toContain('min-width: 0; overflow-wrap: anywhere;');
    expect(css).toContain('.admin-dispatch__nearest-error-body {\n  display: flex; flex-direction: column; align-items: flex-start;');
    expect(css).toContain('.admin-dispatch__nearest-error-body p { margin: 0; }');
    expect(compileTemplate({ filename: "AdminDispatchView.vue", id: "nearest-error", source: markup }).errors).toEqual([]);
    expect(compileStyle({ filename: "AdminDispatchView.vue", id: "nearest-error", scoped: true, source: css }).errors).toEqual([]);
  });
});
