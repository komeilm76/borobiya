import { describe, expect, it, vi } from "vitest";
import type { Map as MapLibreMap } from "maplibre-gl";
import { applyOverlayOperations, overlayState, tripStyle } from "./map-overlays";
import { planOverlaySync, planOverlayRemoval, lineOverlay } from "@/map/overlay-sync";
describe("V2 overlay execution boundary", () => {
  it("does not mutate a loading style", () => {
    const map = { isStyleLoaded: () => false, getSource: () => undefined, getLayer: () => undefined } as unknown as MapLibreMap;
    expect(planOverlaySync(overlayState(map), tripStyle("primary", "muted"), () => lineOverlay([]))).toEqual([]);
  });
  it("adds sources before layers, restores after reload and removes layers before sources", () => {
    const sources = new Map(), layers = new Map(); const calls: string[] = [];
    const map = { isStyleLoaded: () => true, getSource: (id: string) => sources.get(id), getLayer: (id: string) => layers.get(id),
      addSource: (id: string) => { calls.push("source"); sources.set(id, { setData: vi.fn() }); },
      addLayer: (layer: { id: string }) => { calls.push("layer"); layers.set(layer.id, layer); },
      setPaintProperty: vi.fn(), removeLayer: (id: string) => { calls.push("remove-layer"); layers.delete(id); },
      removeSource: (id: string) => { calls.push("remove-source"); sources.delete(id); }
    } as unknown as MapLibreMap;
    const style = tripStyle("primary", "muted");
    const paint = () => applyOverlayOperations(map, planOverlaySync(overlayState(map), style, () => lineOverlay([[51, 35], [51.1, 35.1]])));
    paint(); expect(calls).toEqual(["source", "layer", "layer"]);
    sources.clear(); layers.clear(); calls.length = 0; paint(); expect(calls).toEqual(["source", "layer", "layer"]);
    calls.length = 0; applyOverlayOperations(map, planOverlayRemoval(overlayState(map), style));
    expect(calls).toEqual(["remove-layer", "remove-layer", "remove-source"]);
  });
});
