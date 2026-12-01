import { describe, expect, it, vi } from "vitest";
import type { Marker } from "maplibre-gl";
import { cloneSelectionPinSvg, MAP_SELECTION_PIN_COLOR, selectionPinPixel } from "./selection-pin";

describe("selection pin visual identity", () => {
  it("clones the native default marker SVG instead of approximating its geometry, shadow, or outline", () => {
    const copy = {} as SVGSVGElement;
    const cloneNode = vi.fn(() => copy);
    const querySelector = vi.fn(() => ({ cloneNode }));
    const getElement = vi.fn(() => ({ querySelector }));
    const options = vi.fn();
    class NativeMarkerStub {
      constructor(value: unknown) { options(value); }
      getElement = getElement;
    }
    const result = cloneSelectionPinSvg(NativeMarkerStub as unknown as typeof Marker);
    expect(result).toBe(copy);
    expect(options).toHaveBeenCalledWith({ color: MAP_SELECTION_PIN_COLOR });
    expect(querySelector).toHaveBeenCalledWith("svg");
    expect(cloneNode).toHaveBeenCalledWith(true);
  });

  it("does not invent a substitute pin when the native SVG is unavailable", () => {
    class NoSvgMarkerStub {
      getElement() { return { querySelector: () => null }; }
    }
    expect(cloneSelectionPinSvg(NoSvgMarkerStub as unknown as typeof Marker)).toBeNull();
  });

  it("keeps the pin tip aligned with the native marker through borders and sheet scaling", () => {
    const wrap = { offsetWidth: 300, offsetHeight: 200, clientLeft: 1, clientTop: 1 };
    const frame = { left: 50, top: 80, width: 300, height: 200 };
    const marker = { left: 138.5, top: 96.5, width: 27, height: 41 };
    expect(selectionPinPixel(marker, frame, wrap)).toEqual({ x: 101, y: 50 });
    // Vuetify may temporarily scale the sheet while it opens. Screen rects
    // double, but local CSS coordinates (and the target) must stay unchanged.
    expect(selectionPinPixel(
      { left: 227, top: 113, width: 54, height: 82 },
      { left: 50, top: 80, width: 600, height: 400 }, wrap
    )).toEqual({ x: 101, y: 50 });
  });

  it("does not place a phantom overlay before the map has measurable geometry", () => {
    const wrap = { offsetWidth: 300, offsetHeight: 200, clientLeft: 1, clientTop: 1 };
    expect(selectionPinPixel({ left: 0, top: 0, width: 27, height: 41 },
      { left: 0, top: 0, width: 0, height: 200 }, wrap)).toBeNull();
  });
});
