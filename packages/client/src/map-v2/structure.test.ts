import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileStyle, compileTemplate, parse } from "vue/compiler-sfc";
const view = readFileSync(new URL("../views/_user/UserMapV2View.vue", import.meta.url), "utf8");
describe("V2 entry and component compilation", () => {
  it("is a new route with a persistent canvas, not a V1 wrapper", () => {
    const router = readFileSync(new URL("../router/index.ts", import.meta.url), "utf8");
    expect(router).toContain('path: "/_user/map_v2"');
    expect(view.match(/<MapCanvas\b/g)).toHaveLength(1);
    expect(view).not.toContain("UserMapView.vue");
    expect(view).toContain(":map=\"map\"");
    expect(view).toContain("components/map-v2/MissionWorkspace.vue");
    expect(view).not.toContain("UserMissionView.vue");
  });
  it("compiles each new template and scoped style without errors", () => {
    const directory = new URL("../components/map-v2/", import.meta.url);
    const files = [new URL("../views/_user/UserMapV2View.vue", import.meta.url), ...readdirSync(directory).filter(name => name.endsWith(".vue")).map(name => new URL(name, directory))];
    for (const file of files) {
      const { descriptor, errors } = parse(readFileSync(file, "utf8")); expect(errors).toEqual([]);
      expect(compileTemplate({ source: descriptor.template!.content, filename: file.pathname, id: "map-v2" }).errors).toEqual([]);
      for (const style of descriptor.styles) expect(compileStyle({ source: style.content, filename: file.pathname, id: "map-v2", scoped: style.scoped }).errors).toEqual([]);
    }
  });
});
