import { onScopeDispose, shallowRef, watch, type Ref } from "vue";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { CompanionMapPeer } from "@/live/companion-locations";
import { companionMapRect, layoutCompanions, type CompanionControl } from "./companion-layout";

/** One frame per camera batch. This layer owns neither GPS nor any network subscription. */
export function useCompanionMap(options: {
  map: Ref<MapLibreMap | null>; peers: Ref<readonly CompanionMapPeer[]>; enabled: Ref<boolean>;
  dockTop: () => number | undefined;
}, runtime = { request: (callback: FrameRequestCallback) => requestAnimationFrame(callback), cancel: (id: number) => cancelAnimationFrame(id) }) {
  const controls = shallowRef<CompanionControl[]>([]);
  let frame: number | null = null, disposed = false;
  function paint(): void {
    frame = null;
    const map = options.map.value;
    if (disposed || !map || !options.enabled.value) { controls.value = []; return; }
    const bounds = map.getContainer().getBoundingClientRect();
    const rect = companionMapRect(bounds.width, bounds.height, options.dockTop());
    controls.value = rect ? layoutCompanions(options.peers.value.map(peer => ({ peer, ...map.project(peer.position) })), rect) : [];
  }
  function schedule(): void { if (!disposed && frame === null) frame = runtime.request(paint); }
  const events = ["move", "resize", "style.load"] as const;
  watch(options.map, (map, previous) => {
    for (const event of events) { previous?.off(event, schedule); map?.on(event, schedule); }
    controls.value = []; schedule();
  }, { immediate: true, flush: "sync" });
  watch([options.peers, options.enabled], () => {
    // Remove withdrawn/hidden identities synchronously; never wait a frame for privacy.
    const allowed = new Set(options.peers.value.map(peer => peer.userId));
    controls.value = options.enabled.value ? controls.value.filter(control => control.peers.every(peer => allowed.has(peer.userId))) : [];
    schedule();
  }, { flush: "sync" });
  onScopeDispose(() => {
    disposed = true;
    if (frame !== null) runtime.cancel(frame);
    for (const event of events) options.map.value?.off(event, schedule);
    controls.value = [];
  });
  return { controls };
}
