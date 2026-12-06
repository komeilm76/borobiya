import { afterEach, describe, expect, it, vi } from "vitest";
import { attachTripHold } from "./trip-hold";
function setup() {
  vi.useFakeTimers();
  const surface = new EventTarget(), events = new EventTarget();
  let moving = false, enabled = true;
  const listeners = new Map<string, () => void>();
  const unproject = vi.fn(() => ({ lat: 35.7, lng: 51.4 })), select = vi.fn();
  const adapter = attachTripHold({ getCanvas: () => surface, getCanvasContainer: () => ({ getBoundingClientRect: () => ({ left: 20, top: 30 }) }),
    unproject, isMoving: () => moving, on: (name: string, listener: () => void) => listeners.set(name, listener),
    off: (name: string) => listeners.delete(name) } as unknown as Parameters<typeof attachTripHold>[0], { enabled: () => enabled, select }, events);
  const dispatch = (type: string, props = {}, target = events) => {
    const event = new Event(type, { cancelable: true });
    Object.assign(event, { pointerId: 1, clientX: 120, clientY: 130, button: 0, isPrimary: true, pointerType: "touch", ...props });
    target.dispatchEvent(event); return event;
  };
  return { adapter, select, unproject, listeners, down: (props = {}) => dispatch("pointerdown", props, surface), dispatch,
    context: () => dispatch("contextmenu", {}, surface),
    disable: () => { enabled = false; }, moveCamera: () => { moving = true; } };
}
afterEach(() => vi.useRealTimers());
describe("V2 canvas-only hold adapter", () => {
  it("selects the held coordinates once and suppresses post-hold click/context menu", () => {
    const s = setup();
    try {
      s.down(); expect(s.context().defaultPrevented).toBe(true);
      vi.advanceTimersByTime(550);
      expect(s.unproject).toHaveBeenCalledWith([100, 100]); expect(s.select).toHaveBeenCalledExactlyOnceWith({ lat: 35.7, lon: 51.4 });
      expect(s.context().defaultPrevented).toBe(true); expect(s.adapter.suppressesClick()).toBe(true); vi.advanceTimersByTime(1001); expect(s.adapter.suppressesClick()).toBe(false);
    } finally { s.adapter.dispose(); }
  });
  it("removes all canvas/window/map listeners on disposal", () => {
    const s = setup(); s.adapter.dispose();
    s.down(); vi.advanceTimersByTime(600);
    expect(s.select).not.toHaveBeenCalled(); expect(s.context().defaultPrevented).toBe(false);
    expect(s.listeners.size).toBe(0);
  });
  for (const reason of ["drag", "up", "cancel", "outside", "secondFinger", "blur", "mapMove", "disabled", "moving", "dispose"] as const) {
    it(`never commits after ${reason}`, () => {
      const s = setup();
      try {
        s.down();
        if (reason === "drag") s.dispatch("pointermove", { clientX: 180 });
        if (reason === "up") s.dispatch("pointerup");
        if (reason === "cancel") s.dispatch("pointercancel");
        if (reason === "outside") s.dispatch("pointerdown");
        if (reason === "secondFinger") s.down({ pointerId: 2, isPrimary: false });
        if (reason === "blur") s.dispatch("blur");
        if (reason === "mapMove") s.listeners.get("movestart")?.();
        if (reason === "disabled") s.disable();
        if (reason === "moving") s.moveCamera();
        if (reason === "dispose") s.adapter.dispose();
        vi.advanceTimersByTime(600); expect(s.select).not.toHaveBeenCalled();
      } finally { s.adapter.dispose(); }
    });
  }
});
