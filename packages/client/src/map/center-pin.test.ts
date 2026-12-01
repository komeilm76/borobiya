import { describe, expect, it } from "vitest";
import type { Map as MapLibreMap } from "maplibre-gl";
import { centerPinPoint } from "./center-pin";

type Camera = Pick<MapLibreMap, "getCenter" | "getMaxBounds" | "isMoving">;
function camera(lng: number, lat: number, moving = false, allowed = true): Camera {
  return {
    getCenter: () => ({ lng, lat }) as ReturnType<Camera["getCenter"]>,
    isMoving: () => moving,
    getMaxBounds: () => allowed ? null as unknown as ReturnType<Camera["getMaxBounds"]> :
      ({ contains: () => false }) as unknown as ReturnType<Camera["getMaxBounds"]>
  };
}

describe("center pin map selection", () => {
  it("reads the settled map center and normalizes world copies for persisted coordinates", () => {
    expect(centerPinPoint(camera(51.123456, 35.4))).toEqual({ lon: 51.123456, lat: 35.4 });
    expect(centerPinPoint(camera(411, 35.4))).toEqual({ lon: 51, lat: 35.4 });
    expect(centerPinPoint(camera(-181, -20))).toEqual({ lon: 179, lat: -20 });
    expect(centerPinPoint(camera(180, 0))).toEqual({ lon: 180, lat: 0 });
    expect(centerPinPoint(camera(-180, 0))).toEqual({ lon: -180, lat: 0 });
  });
  it("does not confirm while panning, outside installed bounds or with invalid coordinates", () => {
    expect(centerPinPoint(null)).toBeNull();
    expect(centerPinPoint(camera(51, 35, true))).toBeNull();
    expect(centerPinPoint(camera(51, 35, false, false))).toBeNull();
    expect(centerPinPoint(camera(51, 91))).toBeNull();
    expect(centerPinPoint(camera(Infinity, 20))).toBeNull();
  });
});
