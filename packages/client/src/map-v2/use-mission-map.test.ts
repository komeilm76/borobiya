import { effectScope, ref, shallowRef } from "vue";
import { describe, expect, it, vi } from "vitest";
import type { Map as MapLibreMap, Marker, MapMouseEvent } from "maplibre-gl";
import { createMapPointElement } from "@/components/map/map-point";
import type { MissionWorkspaceController } from "./use-mission-workspace";
import { MISSION_ROUTE_SOURCE, useMissionMap } from "./use-mission-map";
vi.mock("@/components/map/map-point", () => ({ createMapPointElement: vi.fn(() => ({ setAttribute: vi.fn(), classList: { toggle: vi.fn() } })), positionMapPointLabels: vi.fn() }));
vi.mock("@/components/map/coincident-points", () => ({ spreadCoincidentPoints: vi.fn() }));
function mapFixture() {
  const listeners = new Map<string, Set<(...args: never[]) => void>>(), sources = new Map<string, { setData: ReturnType<typeof vi.fn> }>(), layers = new Set<string>();
  const map = { on: vi.fn((event: string, fn: (...args: never[]) => void) => { if (!listeners.has(event)) listeners.set(event, new Set()); listeners.get(event)!.add(fn); }),
    off: vi.fn((event: string, fn: (...args: never[]) => void) => listeners.get(event)?.delete(fn)),
    isStyleLoaded: () => true, getSource: (id: string) => sources.get(id), getLayer: (id: string) => layers.has(id),
    addSource: vi.fn((id: string) => sources.set(id, { setData: vi.fn() })), addLayer: vi.fn((item: { id: string }) => layers.add(item.id)),
    setPaintProperty: vi.fn(), removeLayer: vi.fn((id: string) => layers.delete(id)), removeSource: vi.fn((id: string) => sources.delete(id)),
    getCenter: () => ({ lat: 35.7, lng: 51.4 }), getMaxBounds: () => null, isMoving: () => false, fitBounds: vi.fn(), easeTo: vi.fn() };
  return { map: map as unknown as MapLibreMap, raw: map, listeners, sources, layers, emit: (event: string) => listeners.get(event)?.forEach(fn => fn()) };
}
class TestMarker {
  static all: TestMarker[] = [];
  element: HTMLElement;
  remove = vi.fn(); setLngLat = vi.fn(() => this); addTo = vi.fn(() => this);
  constructor(options: { element: HTMLElement }) { this.element = options.element; TestMarker.all.push(this); }
  getElement() { return this.element; }
}
function setup() {
  TestMarker.all = [];
  const scope = effectScope(), first = mapFixture(), map = shallowRef<MapLibreMap | null>(first.map), visible = ref(true), marker = shallowRef(TestMarker as unknown as typeof Marker);
  const m = { authorizedId: ref<string | null>("mission"), tool: ref(null), picking: ref(false), pickMode: ref("direct"),
    navigation: { active: ref(false) }, pause: vi.fn(), addStop: vi.fn(), openRoute: vi.fn(), openSection: vi.fn(),
    routing: { target: ref({ missionId: "mission", incident: { lat: 35.75, lon: 51.45 } }), selectedRoute: ref(null), from: ref(null), via: ref<{ lat: number; lon: number }[]>([]),
      order: ref([0, 1]), step: ref(0), selectStep: vi.fn() } } as unknown as MissionWorkspaceController;
  const frames = new Map<number, FrameRequestCallback>(); let key = 0;
  const runtime = { request: vi.fn((fn: FrameRequestCallback) => { frames.set(++key, fn); return key; }), cancel: vi.fn((id: number) => { frames.delete(id); }) };
  const color = ref("#123456");
  const renderer = scope.run(() => useMissionMap({ map, marker, visible, color, reducedMotion: ref(true), mission: m }, runtime))!;
  return { scope, first, map, visible, m, runtime, frames, renderer, color };
}
describe("independent mission map ownership", () => {
  it("updates keyed markers, removes hidden private overlays immediately and restores style-owned line", () => {
    const s = setup();
    try {
      expect(TestMarker.all).toHaveLength(1); const incident = TestMarker.all[0]!;
      s.m.routing.via.value = [{ lat: 35.71, lon: 51.41 }]; expect(TestMarker.all).toHaveLength(2); expect(incident.remove).not.toHaveBeenCalled();
      s.first.layers.clear(); s.first.sources.clear(); s.first.emit("idle"); expect(s.first.sources.has(MISSION_ROUTE_SOURCE)).toBe(true);
      s.visible.value = false; expect(incident.remove).toHaveBeenCalledOnce(); expect(s.first.sources.size).toBe(0);
      s.first.emit("idle"); expect(s.first.sources.size).toBe(0);
      s.visible.value = true; expect(s.first.sources.has(MISSION_ROUTE_SOURCE)).toBe(true);
    } finally { s.scope.stop(); }
  });
  it("detaches old-map listeners/layers and cancels frame work on replacement and disposal", () => {
    const s = setup(), next = mapFixture();
    s.map.value = next.map;
    expect([...s.first.listeners.values()].every(set => set.size === 0)).toBe(true); expect(s.first.sources.size).toBe(0);
    expect(next.sources.has(MISSION_ROUTE_SOURCE)).toBe(true); next.emit("move"); next.emit("resize"); expect(s.frames.size).toBe(1);
    s.scope.stop(); expect([...next.listeners.values()].every(set => set.size === 0)).toBe(true); expect(next.sources.size).toBe(0); expect(s.frames.size).toBe(0);
  });
  it("does not reframe hidden/guiding maps or accept hidden stop picking, and uses instant reduced-motion framing", () => {
    const s = setup();
    try {
      s.renderer.frame(); expect(s.first.raw.easeTo).toHaveBeenLastCalledWith(expect.objectContaining({ duration: 0 }));
      const beforeTheme = s.first.raw.easeTo.mock.calls.length;
      s.color.value = "#abcdef"; expect(s.first.raw.easeTo).toHaveBeenCalledTimes(beforeTheme);
      s.renderer.confirmCenter(); expect(s.m.addStop).not.toHaveBeenCalled();
      s.m.picking.value = true; s.m.pickMode.value = "center"; s.renderer.confirmCenter();
      expect(s.m.addStop).toHaveBeenCalledWith(35.7, 51.4); vi.mocked(s.m.addStop).mockClear();
      s.m.navigation.active.value = true; const count = s.first.raw.easeTo.mock.calls.length;
      s.m.routing.via.value = [{ lat: 35.7, lon: 51.4 }]; expect(s.first.raw.easeTo).toHaveBeenCalledTimes(count);
      s.visible.value = false; s.renderer.frame(); expect(s.first.raw.easeTo).toHaveBeenCalledTimes(count);
      s.m.picking.value = true;
      const click = [...s.first.listeners.get("click")!][0] as unknown as (event: Partial<MapMouseEvent>) => void;
      click({ lngLat: { lat: 35.71, lng: 51.41 } as MapMouseEvent["lngLat"] }); expect(s.m.addStop).not.toHaveBeenCalled();
      expect(createMapPointElement).toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });
});
