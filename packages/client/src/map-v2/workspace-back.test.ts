import { describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref } from "vue";
import { isWorkspaceBack, topWorkspaceOverlay } from "./workspace-back";
const hooks = vi.hoisted(() => ({ leave: vi.fn(), update: vi.fn() }));
vi.mock("vue-router", () => ({ onBeforeRouteLeave: hooks.leave, onBeforeRouteUpdate: hooks.update }));
import { useWorkspaceBack } from "./use-workspace-back";

describe("workspace overlay ownership", () => {
  it("lets only the highest overlay consume Back, with native ownership for unknown surfaces", () => {
    expect(topWorkspaceOverlay([])).toEqual({ owner: "none", surface: null });
    expect(topWorkspaceOverlay([{ zIndex: 2000, owner: "mission" }, { zIndex: 2002, owner: null }]).owner).toBe("native");
    expect(topWorkspaceOverlay([{ zIndex: 2004, owner: "secondary" }, { zIndex: 2002, owner: "trip" }]).owner).toBe("secondary");
    expect(topWorkspaceOverlay([{ zIndex: 2000, owner: "mission" }, { zIndex: 2000, owner: "trip" }]).owner).toBe("trip");
    expect(topWorkspaceOverlay([{ zIndex: NaN, owner: null }, { zIndex: 2000, owner: "mission" }]).owner).toBe("mission");
    expect(topWorkspaceOverlay([{ zIndex: 2000, owner: "unrecognized" }]).owner).toBe("native");
  });
  it("preserves the exact top trip surface when arrival stacks above end-trip consent", () => {
    expect(topWorkspaceOverlay([{ zIndex: 2000, owner: "trip", surface: "end" },
      { zIndex: 2002, owner: "trip", surface: "arrival" }])).toEqual({ owner: "trip", surface: "arrival" });
  });
  it("requires finite decreasing SPA history positions", () => {
    expect(isWorkspaceBack(5, 6)).toBe(true);
    for (const [current, previous] of [[6, 6], [7, 6], [undefined, 6], [5, null], [NaN, 6], [5, Infinity], ["5", 6]])
      expect(isWorkspaceBack(current, previous)).toBe(false);
  });
});
describe("committed workspace Back guard", () => {
  it("updates after successful navigation, not dismissal, and leaves forward/auth redirects untouched", async () => {
    const scope = effectScope(), routeKey = ref("initial"), enabled = ref(true), dismiss = vi.fn(() => true);
    let position = 10;
    scope.run(() => useWorkspaceBack({ routeKey, enabled, dismiss }, () => position, () => () => {}));
    const guard = hooks.leave.mock.lastCall![0] as () => false | undefined;
    expect(hooks.update.mock.lastCall![0]).toBe(guard);
    expect(guard()).toBeUndefined(); position = 11; expect(guard()).toBeUndefined();
    routeKey.value = "next"; await nextTick();
    position = 10; expect(guard()).toBe(false); expect(guard()).toBe(false);
    enabled.value = false; expect(guard()).toBeUndefined(); enabled.value = true;
    dismiss.mockReturnValue(false); expect(guard()).toBeUndefined();
    routeKey.value = "initial"; await nextTick();
    position = 11; expect(guard()).toBeUndefined(); expect(dismiss).toHaveBeenCalledTimes(3);
    scope.stop();
  });
  it("defers query cleanup until restored, once only, and removes listeners on teardown", async () => {
    const scope = effectScope(), routeKey = ref("offer"), enabled = ref(true), cleanup = vi.fn(), stop = vi.fn();
    let position = 11, restored!: () => void;
    scope.run(() => useWorkspaceBack({ routeKey, enabled, dismiss: () => cleanup }, () => position, callback => { restored = callback; return stop; }));
    const guard = hooks.update.mock.lastCall![0] as () => false | undefined;
    position = 10; expect(guard()).toBe(false); restored(); expect(cleanup).not.toHaveBeenCalled();
    position = 11; restored(); restored(); expect(cleanup).toHaveBeenCalledOnce();
    position = 10; guard(); routeKey.value = "other-route"; await nextTick(); restored(); expect(cleanup).toHaveBeenCalledOnce();
    position = 9; guard(); position = 10; enabled.value = false; restored(); expect(cleanup).toHaveBeenCalledOnce();
    enabled.value = true; position = 9; guard(); scope.stop(); position = 10; restored();
    expect(cleanup).toHaveBeenCalledOnce(); expect(stop).toHaveBeenCalledOnce();
  });
});
