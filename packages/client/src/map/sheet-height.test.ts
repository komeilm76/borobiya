import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { measureSheetPx } from "./sheet-height";

describe("measureSheetPx", () => {
  it("measures a sheet's own height in whole pixels", () => {
    expect(measureSheetPx("height", 800, { height: 241.2, top: 500 })).toBe(242);
    expect(measureSheetPx("height", 800, { height: 240, top: 500 })).toBe(240);
  });

  it("measures from the sheet top to the viewport bottom, safe-area included by the caller", () => {
    expect(measureSheetPx("to-bottom", 800, { height: 300, top: 500 })).toBe(300);
    expect(measureSheetPx("to-bottom", 801, { height: 300, top: 500.4 })).toBe(301);
  });

  it("never publishes a negative or fractional CSS length", () => {
    expect(measureSheetPx("to-bottom", 800, { height: 300, top: 900 })).toBe(0);
    expect(measureSheetPx("height", 800, { height: -10, top: 0 })).toBe(0);
  });
});

describe("sheet height lifecycle ownership", () => {
  // The map views used to carry four near-identical ResizeObserver watchers;
  // the remove/re-measure lifecycle now lives in exactly one module.
  const source = readFileSync(new URL("./sheet-height.ts", import.meta.url), "utf8");

  it("removes the CSS variable on cleanup and re-measures through one update path", () => {
    expect(source).toContain("root.style.removeProperty(options.variable)");
    expect(source).toContain("new ResizeObserver(measure)");
    expect(source.match(/removeProperty\(options\.variable\)/g)).toHaveLength(2);
  });
});
