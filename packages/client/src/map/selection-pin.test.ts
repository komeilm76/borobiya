import { describe, expect, it, vi } from "vitest";
import type { Marker } from "maplibre-gl";
import { cloneSelectionPinSvg, MAP_SELECTION_PIN_COLOR } from "./selection-pin";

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
});
