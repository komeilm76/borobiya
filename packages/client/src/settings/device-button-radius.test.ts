import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { designTokenStylesheet, radii } from "../styles/tokens";

const view = readFileSync(new URL("../views/_user/UserDevicesView.vue", import.meta.url), "utf8");
const panel = readFileSync(new URL("../components/settings/DevicePriorityPanel.vue", import.meta.url), "utf8");
const globalCss = readFileSync(new URL("../styles/tailwind.css", import.meta.url), "utf8");
const vuetify = readFileSync(new URL("../plugins/vuetify.ts", import.meta.url), "utf8");
const sourceRoot = fileURLToPath(new URL("../", import.meta.url));

function vueFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? vueFiles(path) : entry.isFile() && path.endsWith(".vue") ? [path] : [];
  });
}

describe("configurable button corners", () => {
  it("uses Vuetify's shared default instead of CSS radius overrides on individual controls", () => {
    expect(vuetify).toContain('VBtn: { rounded: "lg" }');
    expect(globalCss).toContain("var(--bb-radius-button, 12px) !important");
    expect(globalCss).toContain("var(--bb-radius-button-compact, 8px) !important");
    expect(globalCss).toContain("var(--bb-map-action-radius, var(--bb-radius-control, 14px)) !important");
    expect(panel).not.toMatch(/\.device-priority[^{}]*\.v-btn[^{}]*\{[^}]*border-radius:/s);
    expect(view).not.toMatch(/\.user-devices__shares-link\s*\{[^}]*border-radius:/);
    expect(view).toContain('class="user-devices__back bb-interactive"');
    expect(view).not.toMatch(/\.user-devices__back\s*\{[^}]*border-radius:/);
  });

  it("has no component-local Vuetify button radius overrides", () => {
    const exceptions = vueFiles(sourceRoot).flatMap((path) => {
      const source = readFileSync(path, "utf8");
      const styles = [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((match) => match[1] ?? "");
      const rules = styles.flatMap((style) => [...style.matchAll(/([^{}]*\.v-btn(?!-group|__)[^{}]*)\{([^{}]*)\}/g)]);
      return rules.filter(([, , body]) => /border-radius\s*:/.test(body ?? "")).map(([rule]) => `${relative(sourceRoot, path)}: ${rule?.trim()}`);
    });
    expect(exceptions).toEqual([]);
  });

  it("keeps the app's design-token radii for non-Vuetify surfaces", () => {
    const stylesheet = designTokenStylesheet();
    expect(radii.button).toBe(12);
    expect(radii["button-compact"]).toBe(8);
    expect(stylesheet).toContain(`--bb-radius-button: ${radii.button}px`);
    expect(stylesheet).toContain(`--bb-radius-button-compact: ${radii["button-compact"]}px`);
  });
});
