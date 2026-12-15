import { describe, expect, it } from "vitest";
import { formatDistanceFa, haversineMetres } from "./distance";

// Pins the unified implementations that replaced three haversine copies and two
// distance formatters (equivalence-checked against the old code on 2026-12-15:
// identical haversine results on 200k fuzzed pairs; formatter differs only at
// the 999.5 m rounding boundary, on invalid input, and in the whole-kilometre
// trailing decimal — see formatRouteDistance in @/sos/route-preview).
describe("haversineMetres", () => {
  it("returns zero for identical points and the antipodal distance for opposite points", () => {
    expect(haversineMetres({ lat: 35.6892, lon: 51.389 }, { lat: 35.6892, lon: 51.389 })).toBe(0);
    expect(haversineMetres({ lat: 0, lon: 0 }, { lat: 0, lon: 180 })).toBeCloseTo(20_015_086.796, 3);
    expect(haversineMetres({ lat: 90, lon: 0 }, { lat: -90, lon: 180 })).toBeCloseTo(20_015_086.796, 3);
  });

  it("matches the known one-degree equatorial arc and stays symmetric", () => {
    const a = { lat: 0, lon: 0 };
    const b = { lat: 0, lon: 1 };
    expect(haversineMetres(a, b)).toBeGreaterThan(111_000);
    expect(haversineMetres(a, b)).toBeLessThan(111_400);
    expect(haversineMetres(a, b)).toBe(haversineMetres(b, a));
    expect(haversineMetres({ lat: 35.7, lon: 51.4 }, { lat: 35.8, lon: 51.5 }))
      .toBeCloseTo(haversineMetres({ lat: 35.8, lon: 51.5 }, { lat: 35.7, lon: 51.4 }), 9);
  });
});

describe("formatDistanceFa", () => {
  it("chooses the unit after rounding, at the 999.5 m boundary", () => {
    expect(formatDistanceFa(999.4)).toBe("۹۹۹ متر");
    expect(formatDistanceFa(999.5)).toBe("۱٫۰ کیلومتر");
    expect(formatDistanceFa(999.6)).toBe("۱٫۰ کیلومتر");
  });

  it("renders whole kilometres with one decimal, like the admin responder list always did", () => {
    expect(formatDistanceFa(1000)).toBe("۱٫۰ کیلومتر");
    expect(formatDistanceFa(4120)).toBe("۴٫۱ کیلومتر");
    expect(formatDistanceFa(423.4)).toBe("۴۲۳ متر");
    expect(formatDistanceFa(0)).toBe("۰ متر");
  });

  it("never leaks NaN, infinity or negative values into the UI", () => {
    for (const invalid of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -5, -0.1]) {
      expect(formatDistanceFa(invalid)).toBe("نامشخص");
    }
  });
});
