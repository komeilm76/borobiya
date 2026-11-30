import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { responderIconSchema } from "@shared/index";
import { responderIconName, responderIconOptions } from "./responder-icons";

describe("responder category icons", () => {
  it("offers a bundled symbol for each stored category choice", () => {
    expect(responderIconOptions.map(({ value }) => value)).toEqual(responderIconSchema.options);
    const mdi = readFileSync(new URL("../../node_modules/@mdi/font/css/materialdesignicons.css", import.meta.url), "utf8");
    for (const option of responderIconOptions) {
      expect(responderIconName(option.value)).toBe(option.icon);
      expect(option.icon).toMatch(/^mdi-[a-z-]+$/);
      expect(option.label).not.toBe("");
      expect(mdi).toContain(`.${option.icon}::before`);
    }
    expect(responderIconName()).toBe(responderIconName("general"));
    expect(responderIconOptions.slice(7).map(({ value }) => value)).toEqual([
      "technical", "heating", "mechanic", "machinery", "ride"
    ]);
  });
});
