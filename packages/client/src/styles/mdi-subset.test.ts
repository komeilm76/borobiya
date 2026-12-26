import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Guards the generated mdi-subset.css (scripts/subset-mdi-icons.py): every icon
// name the production bundle can render must keep a class in the subset, or it
// silently renders blank (as mdi-sparkles did in PlaceholderPage before 2026-12).
const stylesDir = new URL(".", import.meta.url);
const srcDir = new URL("../", import.meta.url);
const subsetCss = readFileSync(new URL("./mdi-subset.css", stylesDir), "utf8");
const subsetFontPath = new URL("../assets/materialdesignicons-subset.woff2", stylesDir);

// Quoted/space-prefixed literals only, so prose like "subset-mdi-icons.py"
// in comments is not mistaken for an icon reference (mirrors the generator).
const ICON_NAME = /(?<=["'`\s])mdi-[a-z0-9]+(?:-[a-z0-9]+)*/g;
// Names that appear in library strings but are not drawable icons.
const NON_ICON_NAMES = new Set(["mdi-unocss"]);

function collectFrom(dir: URL, suffixes: string[], skipTestFiles: boolean): Set<string> {
  const found = new Set<string>();
  const visit = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) visit(path);
      else if (suffixes.some((suffix) => entry.name.endsWith(suffix)) &&
        !(skipTestFiles && entry.name.endsWith(".test.ts"))) {
        for (const match of readFileSync(path, "utf8").matchAll(ICON_NAME)) found.add(match[0]);
      }
    }
  };
  visit(dir.pathname);
  return found;
}

describe("subset MDI icon font", () => {
  it("stays a small generated subset with a woff2 @font-face, not the full library font", () => {
    expect(subsetCss).toContain('font-family: "Material Design Icons"');
    expect(subsetCss).toContain('url("../assets/materialdesignicons-subset.woff2") format("woff2")');
    expect(subsetCss).not.toContain("materialdesignicons-webfont.eot");
    // The full upstream woff2 is ~394 KiB; the subset must stay an order smaller.
    expect(existsSync(subsetFontPath)).toBe(true);
    expect(statSync(subsetFontPath).size).toBeLessThan(64 * 1024);
  });

  it("covers every icon referenced by production client source", () => {
    const used = collectFrom(srcDir, [".vue", ".ts"], true);
    const missing = [...used].filter((name) => !subsetCss.includes(`.${name}::before`)).sort();
    expect(missing).toEqual([]);
  });

  it("covers Vuetify's internal default icons shipped in its lib build", () => {
    const vuetifyLib = new URL("../../node_modules/vuetify/lib", stylesDir);
    const used = collectFrom(vuetifyLib, [".js"], false);
    const missing = [...used]
      .filter((name) => !NON_ICON_NAMES.has(name) && !subsetCss.includes(`.${name}::before`))
      .sort();
    expect(missing).toEqual([]);
  });
});
