import { describe, expect, it } from "vitest";
import { responderIconSchema } from "@shared/index";
import { responderIconName, responderIconOptions } from "./responder-icons";

describe("responder profile icons", () => {
  it("offers a recognizable built-in symbol for each stored profile choice", () => {
    expect(responderIconOptions.map(({ value }) => value)).toEqual(responderIconSchema.options);
    for (const option of responderIconOptions) {
      expect(responderIconName(option.value)).toBe(option.icon);
      expect(option.icon).toMatch(/^mdi-[a-z-]+$/);
      expect(option.label).not.toBe("");
    }
    expect(responderIconName()).toBe(responderIconName("general"));
  });
});
