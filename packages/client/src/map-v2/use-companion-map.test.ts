import { effectScope, ref, shallowRef } from "vue";
import { describe, expect, it, vi } from "vitest";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { CompanionMapPeer } from "@/live/companion-locations";
import { useCompanionMap } from "./use-companion-map";
function fakeMap() {
  const listeners = new Map<string, () => void>();
  const project = vi.fn(() => ({ x: 500, y: 400 }));
  const map = { project, getContainer: () => ({ getBoundingClientRect: () => ({ width: 1280, height: 800 }) }),
    on: (name: string, callback: () => void) => listeners.set(name, callback), off: (name: string) => listeners.delete(name) } as unknown as MapLibreMap;
  return { map, project, listeners };
}
function setup() {
  const frames = new Map<number, FrameRequestCallback>(); let id = 0;
  const runtime = { request: vi.fn((fn: FrameRequestCallback) => { frames.set(++id, fn); return id; }), cancel: vi.fn((key: number) => { frames.delete(key); }) };
  const first = fakeMap(), map = shallowRef<MapLibreMap | null>(first.map), enabled = ref(true);
  const peers = shallowRef<readonly CompanionMapPeer[]>([{ userId: "a", name: "Alice", position: [51.4, 35.7], stale: true }]);
  const scope = effectScope();
  const layer = scope.run(() => useCompanionMap({ map, enabled, peers, dockTop: () => undefined }, runtime))!;
  const flush = () => { const queued = [...frames.values()]; frames.clear(); queued.forEach(fn => fn(0)); };
  return { first, map, enabled, peers, scope, layer, runtime, flush, frames };
}
describe("V2 companion camera projection lifecycle", () => {
  it("coalesces camera events and preserves a stable keyed control across fresh fixes", () => {
    const s = setup();
    try {
      s.first.listeners.get("move")!(); s.first.listeners.get("resize")!(); expect(s.frames.size).toBe(1); s.flush();
      expect(s.first.project).toHaveBeenCalledOnce(); const key = s.layer.controls.value[0]!.key;
      s.peers.value = [{ ...s.peers.value[0]!, position: [51.41, 35.71], stale: false }];
      expect(s.layer.controls.value).toHaveLength(1); s.flush();
      expect(s.layer.controls.value[0]!.key).toBe(key); expect(s.layer.controls.value[0]!.peers[0]!.stale).toBe(false);
    } finally { s.scope.stop(); }
  });
  it("removes hidden or revoked identities before the next animation frame", () => {
    const s = setup();
    try {
      s.flush(); s.enabled.value = false; expect(s.layer.controls.value).toEqual([]);
      s.enabled.value = true; s.flush(); expect(s.layer.controls.value).toHaveLength(1);
      s.peers.value = []; expect(s.layer.controls.value).toEqual([]); s.flush(); expect(s.layer.controls.value).toEqual([]);
    } finally { s.scope.stop(); }
  });
  it("unsubscribes replaced maps and cancels the queued frame on disposal", () => {
    const s = setup(), second = fakeMap();
    s.map.value = second.map; expect(s.first.listeners.size).toBe(0); expect(second.listeners.size).toBe(3);
    s.flush(); expect(s.first.project).not.toHaveBeenCalled(); expect(second.project).toHaveBeenCalledOnce();
    second.listeners.get("move")!(); s.scope.stop();
    expect(second.listeners.size).toBe(0); expect(s.runtime.cancel).toHaveBeenCalledOnce(); expect(s.frames.size).toBe(0);
    expect(s.layer.controls.value).toEqual([]);
  });
});
