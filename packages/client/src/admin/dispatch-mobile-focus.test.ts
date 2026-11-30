import { describe, expect, it } from "vitest";
import { mobileDispatchStepTarget, nextHiddenResponderFocusId } from "./dispatch-mobile-focus";

describe("mobile dispatch focus destinations", () => {
  it("returns to the visible task, including loading and expanded incident states", () => {
    expect(mobileDispatchStepTarget(false, false, false)).toBe("dispatch-queue");
    expect(mobileDispatchStepTarget(true, false, false)).toBe("dispatch-action-30");
    expect(mobileDispatchStepTarget(true, true, false)).toBe("dispatch-responders");
    expect(mobileDispatchStepTarget(true, true, true)).toBe("dispatch-incident-toggle");
    // A missing record cannot provide an incident header even if a stale flag says expanded.
    expect(mobileDispatchStepTarget(true, false, true)).toBe("dispatch-action-30");
  });

  it("chooses the next removable selection, then the previous, without wrapping to a removed chip", () => {
    expect(nextHiddenResponderFocusId(["a", "b", "c"], "b")).toBe("c");
    expect(nextHiddenResponderFocusId(["a", "b", "c"], "c")).toBe("b");
    expect(nextHiddenResponderFocusId(["a"], "a")).toBeNull();
    expect(nextHiddenResponderFocusId([], "a")).toBeNull();
  });
});
