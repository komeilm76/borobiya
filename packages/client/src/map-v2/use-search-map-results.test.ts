import { effectScope, ref, shallowRef } from "vue";
import { describe, expect, it, vi } from "vitest";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { GeocodeResult } from "@shared/index";
import type { createMarkerRegistry } from "./map-overlays";
import { useSearchMapResults } from "./use-search-map-results";

const first = { placeId: "one", name: "پارک", address: "نشانی اول", lat: 35.7, lon: 51.4 } as GeocodeResult;
const second = { ...first, placeId: "two", address: "نشانی دوم" };
function setup(padding?: () => { top: number; bottom: number; left: number; right: number }) {
  const scope = effectScope(), places = ref([first, second]), mode = ref("trips"), session = ref<string | null>("a");
  const reduced = ref(false), select = vi.fn(), showOnMap = vi.fn(() => true);
  let controls: Parameters<ReturnType<typeof createMarkerRegistry>["sync"]>[0] = [];
  const registry = { sync: vi.fn((points: typeof controls) => { controls = points; }), attach: vi.fn(), clear: vi.fn(), focus: vi.fn(() => true) };
  const camera = { project: () => ({ x: 50, y: 50 }), getZoom: vi.fn(() => 12), getMaxZoom: () => 18,
    easeTo: vi.fn((_options: unknown) => {}), fitBounds: vi.fn((_bounds: unknown, _options: unknown) => {}) };
  const map = shallowRef<MapLibreMap | null>(camera as unknown as MapLibreMap);
  const api = scope.run(() => useSearchMapResults({ map, places, mode, session, reduced, showOnMap, select, padding }, registry))!;
  return { scope, places, mode, session, reduced, select, showOnMap, registry, camera, map, api, controls: () => controls };
}
describe("V2 map-search result presentation", () => {
  it("fits the current snapshot, zooms by two until max zoom, then offers every coincident hit", () => {
    const s = setup();
    try {
      expect(s.api.showAll()).toBe(true); expect(s.camera.fitBounds).toHaveBeenCalledOnce();
      expect(s.controls()).toHaveLength(1); expect(s.controls()[0]!.label).toBe("۲ مکان نزدیک");
      s.controls()[0]!.activate!(); expect(s.camera.fitBounds).toHaveBeenLastCalledWith([[51.4, 35.7], [51.4, 35.7]], { maxZoom: 14, padding: 100, linear: true, duration: 240 });
      expect(s.api.nearby.value).toEqual([]); expect(s.select).not.toHaveBeenCalled();
      s.camera.getZoom.mockReturnValue(18); s.api.paint(); s.controls()[0]!.activate!();
      expect(s.api.nearby.value).toEqual([first, second]); expect(s.select).not.toHaveBeenCalled();
      s.api.choose(second); s.api.choose(second);
      expect(s.select).toHaveBeenCalledExactlyOnceWith(second); expect(s.api.nearby.value).toEqual([]);
    } finally { s.scope.stop(); }
  });
  it("keeps stable distinct group identities despite duplicate names and selects a single current hit", () => {
    const s = setup();
    try {
      s.places.value = [first]; s.api.showAll(); const id = s.controls()[0]!.id;
      s.api.paint(); expect(s.controls()[0]!.id).toBe(id);
      s.controls()[0]!.activate!(); expect(s.select).toHaveBeenCalledExactlyOnceWith(first);
      s.places.value = [second]; expect(s.controls()[0]!.id).not.toBe(id);
    } finally { s.scope.stop(); }
  });
  it("does not show or fit unadmitted results and honors reduced camera motion", () => {
    const s = setup();
    try {
      s.showOnMap.mockReturnValue(false); expect(s.api.showAll()).toBe(false);
      expect(s.api.shown.value).toBe(false); expect(s.controls()).toEqual([]); expect(s.camera.fitBounds).not.toHaveBeenCalled();
      s.showOnMap.mockReturnValue(true); s.reduced.value = true; s.api.showAll(); s.controls()[0]!.activate!();
      expect(s.camera.fitBounds.mock.lastCall![1]).toMatchObject({ duration: 0 });
      expect(s.camera.fitBounds.mock.lastCall![1]).toMatchObject({ duration: 0, linear: true });
    } finally { s.scope.stop(); }
  });
  it("measures fresh occlusion for both fit and cluster zoom without retaining padding", () => {
    let bottom = 400;
    const s = setup(() => ({ top: 100, bottom, left: 36, right: 36 }));
    try {
      s.api.showAll(); expect(s.camera.fitBounds.mock.lastCall![1]).toMatchObject({ padding: { bottom: 400 } });
      bottom = 450; s.controls()[0]!.activate!();
      expect(s.camera.fitBounds.mock.lastCall![1]).toMatchObject({ padding: { bottom: 450 }, linear: true });
      expect(s.camera.fitBounds.mock.lastCall![1]).not.toHaveProperty("absolutePadding");
    } finally { s.scope.stop(); }
  });
  it("passes the admitted chooser snapshot instead of stale label/address fields supplied by a retained caller", () => {
    const s = setup();
    try {
      s.camera.getZoom.mockReturnValue(18); s.api.showAll(); s.controls()[0]!.activate!();
      s.api.choose({ ...second, name: "stale name", address: "stale address" });
      expect(s.select).toHaveBeenCalledExactlyOnceWith(second);
    } finally { s.scope.stop(); }
  });
  it("fences old render callbacks and removes a chooser as soon as its snapshot changes", () => {
    const s = setup();
    try {
      s.camera.getZoom.mockReturnValue(18); s.api.showAll(); const old = s.controls()[0]!.activate!;
      old(); expect(s.api.nearby.value).toHaveLength(2);
      s.places.value = [{ ...first, lon: 51.5 }];
      expect(s.api.nearby.value).toEqual([]); s.api.choose(second); old();
      expect(s.select).not.toHaveBeenCalled(); expect(s.api.nearby.value).toEqual([]);
      expect(s.api.restoreFocus()).toBe(false); expect(s.registry.focus).not.toHaveBeenCalled();
      s.controls()[0]!.activate!(); expect(s.select).toHaveBeenCalledExactlyOnceWith(s.places.value[0]);
    } finally { s.scope.stop(); }
  });
  for (const context of ["mode", "session", "map", "hidden"] as const) it(`withdraws chooser/markers and old callbacks on ${context} replacement`, () => {
    const s = setup();
    try {
      s.camera.getZoom.mockReturnValue(18); s.api.showAll(); const old = s.controls()[0]!.activate!; old();
      if (context === "mode") s.mode.value = "missions";
      else if (context === "session") s.session.value = "b";
      else if (context === "map") s.map.value = { ...s.camera } as unknown as MapLibreMap;
      else s.api.shown.value = false;
      expect(s.api.nearby.value).toEqual([]); expect(s.controls()).toEqual([]);
      old(); s.api.choose(first); expect(s.select).not.toHaveBeenCalled(); expect(s.api.restoreFocus()).toBe(false);
    } finally { s.scope.stop(); }
  });
  it("restores the current cluster once after dismissal, not while open or after selection", () => {
    const s = setup();
    try {
      s.camera.getZoom.mockReturnValue(18); s.api.showAll(); s.controls()[0]!.activate!();
      expect(s.api.restoreFocus()).toBe(false); expect(s.registry.focus).not.toHaveBeenCalled();
      s.api.close(); expect(s.api.restoreFocus()).toBe(true); expect(s.registry.focus).toHaveBeenCalledExactlyOnceWith(s.controls()[0]!.id);
      expect(s.api.restoreFocus()).toBe(false);
      s.controls()[0]!.activate!(); s.api.choose(first);
      expect(s.api.restoreFocus()).toBe(false); expect(s.registry.focus).toHaveBeenCalledOnce();
    } finally { s.scope.stop(); }
  });
  it("offers one safe selection fallback, but discards it when another dialog/context takes ownership", () => {
    const s = setup(), fallback = vi.fn(() => true);
    try {
      s.camera.getZoom.mockReturnValue(18); s.api.showAll(); s.controls()[0]!.activate!(); s.api.choose(first);
      expect(s.api.restoreFocus(fallback)).toBe(true); expect(fallback).toHaveBeenCalledOnce();
      expect(s.api.restoreFocus(fallback)).toBe(false);
      s.controls()[0]!.activate!(); s.api.choose(second); s.api.discardFocus();
      expect(s.api.restoreFocus(fallback)).toBe(false); expect(fallback).toHaveBeenCalledOnce();
      s.controls()[0]!.activate!(); s.api.choose(second); s.session.value = "b";
      expect(s.api.restoreFocus(fallback)).toBe(false); expect(fallback).toHaveBeenCalledOnce();
    } finally { s.scope.stop(); }
  });
  it("does not admit retained Show All calls without a session or outside a search-capable mode", () => {
    const s = setup();
    try {
      s.mode.value = "sharing"; expect(s.api.showAll()).toBe(false);
      s.mode.value = "trips"; s.session.value = null; expect(s.api.showAll()).toBe(false);
      expect(s.showOnMap).not.toHaveBeenCalled(); expect(s.camera.fitBounds).not.toHaveBeenCalled();
      expect(s.controls()).toEqual([]);
    } finally { s.scope.stop(); }
  });
  it("does not honor an earlier close ticket while a newer chooser is open", () => {
    const s = setup();
    try {
      s.camera.getZoom.mockReturnValue(18); s.api.showAll(); s.controls()[0]!.activate!(); s.api.close();
      s.controls()[0]!.activate!(); expect(s.api.restoreFocus()).toBe(false);
      s.api.close(); expect(s.api.restoreFocus()).toBe(true); expect(s.registry.focus).toHaveBeenCalledOnce();
    } finally { s.scope.stop(); }
  });
  it("fences all retained entry points on disposal and removes the presentation without new work", () => {
    const s = setup(); s.camera.getZoom.mockReturnValue(18); s.api.showAll(); const old = s.controls()[0]!.activate!; old();
    s.scope.stop(); expect(s.api.nearby.value).toEqual([]); expect(s.registry.clear).toHaveBeenCalledOnce();
    const syncCalls = s.registry.sync.mock.calls.length;
    old(); s.api.choose(first); s.api.paint(); expect(s.api.showAll()).toBe(false); expect(s.api.restoreFocus()).toBe(false);
    expect(s.registry.sync).toHaveBeenCalledTimes(syncCalls);
    expect(s.select).not.toHaveBeenCalled(); expect(s.registry.focus).not.toHaveBeenCalled();
  });
});
