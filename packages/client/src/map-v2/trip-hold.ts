import type { Map as MapLibreMap } from "maplibre-gl";
import { createHoldToSelect, type HoldPointer } from "@/map/hold-to-select";

type HoldMap = Pick<MapLibreMap, "getCanvas" | "getCanvasContainer" | "isMoving" | "unproject" | "on" | "off">;

/** DOM/map adapter only. The caller rechecks auth, mode and bounds when committing a point. */
export function attachTripHold(map: HoldMap, options: {
  enabled: () => boolean;
  select: (point: { lat: number; lon: number }) => void;
}, events: EventTarget = window) {
  const surface = map.getCanvas();
  let suppressUntil = 0;
  const hold = createHoldToSelect((x, y) => {
    if (!options.enabled() || map.isMoving()) return;
    const rect = map.getCanvasContainer().getBoundingClientRect();
    const point = map.unproject([x - rect.left, y - rect.top]);
    // The browser's click after a completed hold must not select the next trip step.
    suppressUntil = Date.now() + 1000;
    options.select({ lat: point.lat, lon: point.lng });
  });
  const pointer = (event: PointerEvent): HoldPointer => ({ id: event.pointerId, x: event.clientX, y: event.clientY,
    button: event.button, primary: event.isPrimary, type: event.pointerType });
  const down = (event: PointerEvent) => {
    hold.cancel();
    if (options.enabled() && !map.isMoving()) hold.down(pointer(event));
  };
  const outsideDown = (event: Event) => { if (event.target !== surface) hold.cancel(); };
  const move = (event: Event) => hold.move(pointer(event as PointerEvent));
  const up = (event: Event) => hold.up((event as PointerEvent).pointerId);
  const context = (event: Event) => { if (hold.isTouchPending() || Date.now() < suppressUntil) event.preventDefault(); };
  surface.addEventListener("pointerdown", down);
  surface.addEventListener("contextmenu", context);
  events.addEventListener("pointerdown", outsideDown);
  events.addEventListener("pointermove", move);
  events.addEventListener("pointerup", up);
  events.addEventListener("pointercancel", up);
  events.addEventListener("blur", hold.cancel);
  map.on("movestart", hold.cancel);
  return {
    cancel: hold.cancel,
    suppressesClick: () => Date.now() < suppressUntil,
    dispose(): void {
      hold.cancel();
      surface.removeEventListener("pointerdown", down); surface.removeEventListener("contextmenu", context);
      events.removeEventListener("pointerdown", outsideDown); events.removeEventListener("pointermove", move);
      events.removeEventListener("pointerup", up); events.removeEventListener("pointercancel", up);
      events.removeEventListener("blur", hold.cancel); map.off("movestart", hold.cancel);
    }
  };
}
