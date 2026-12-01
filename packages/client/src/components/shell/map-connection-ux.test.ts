import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileStyle, compileTemplate, parse } from "vue/compiler-sfc";

const icon = readFileSync(new URL("./NetworkStatusIcon.vue", import.meta.url), "utf8");
const menu = readFileSync(new URL("./MapSidebar.vue", import.meta.url), "utf8");

describe("connection state in the application menu", () => {
  it("keeps the compact launcher indicator and makes server status readable on touch", () => {
    expect(menu).toContain('<NetworkStatusIcon class="map-sidebar__network" />');
    expect(menu).toContain('<NetworkStatusIcon v-if="open" class="map-sidebar__network-summary" expanded />');
    expect(icon).toContain(":class=\"expanded ? 'network-status-icon__label' : 'sr-only'\"");
    expect(icon).toContain('role="status" aria-live="polite"');
    expect(icon).toContain('monitor.status.value === \'unavailable\'');
    expect(icon).toContain('@click="monitor.check()"');
    expect(menu).toContain('width: calc(100% - 2rem)');
  });

  it("compiles its menu and status indicator without altering normal app chrome", () => {
    for (const [name, source] of [["MapSidebar", menu], ["NetworkStatusIcon", icon]]) {
      const { template, styles } = parse(source, { filename: `${name}.vue` }).descriptor;
      expect(compileTemplate({ filename: `${name}.vue`, id: name, source: template!.content }).errors).toEqual([]);
      for (const style of styles) expect(compileStyle({ filename: `${name}.vue`, id: name,
        source: style.content, scoped: true }).errors).toEqual([]);
    }
  });
});
