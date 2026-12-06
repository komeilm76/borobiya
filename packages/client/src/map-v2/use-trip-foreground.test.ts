import { effectScope } from "vue";
import { describe, expect, it, vi } from "vitest";
import { useTripForeground } from "./use-trip-foreground";
function setup(hidden = false) {
  const state: { visibilityState: DocumentVisibilityState } = { visibilityState: hidden ? "hidden" : "visible" };
  const page = Object.assign(new EventTarget(), state);
  const browser = new EventTarget(), scope = effectScope(), suspend = vi.fn();
  const canUse = scope.run(() => useTripForeground(suspend, { page, browser }))!;
  return { page, browser, scope, suspend, canUse };
}
describe("V2 trip foreground boundary", () => {
  it("checks current visibility even before the visibility event and never resumes on restoration", () => {
    const s = setup();
    try {
      expect(s.canUse()).toBe(true); s.page.visibilityState = "hidden"; expect(s.canUse()).toBe(false);
      s.page.dispatchEvent(new Event("visibilitychange")); expect(s.suspend).toHaveBeenCalledOnce();
      s.page.visibilityState = "visible"; s.page.dispatchEvent(new Event("visibilitychange"));
      s.browser.dispatchEvent(new Event("pageshow")); expect(s.canUse()).toBe(true);
      expect(s.suspend).toHaveBeenCalledOnce();
    } finally { s.scope.stop(); }
  });
  it("starts unavailable on a hidden document and suspends on pagehide independently of visibility", () => {
    const s = setup(true);
    try {
      expect(s.canUse()).toBe(false); expect(s.suspend).not.toHaveBeenCalled();
      s.page.visibilityState = "visible"; s.browser.dispatchEvent(new Event("pagehide"));
      expect(s.suspend).toHaveBeenCalledOnce(); expect(s.canUse()).toBe(true); // Only an explicit action may use it again.
    } finally { s.scope.stop(); }
  });
  it("detaches both listeners and rejects queued actions after scope disposal", () => {
    const s = setup();
    const pageRemove = vi.spyOn(s.page, "removeEventListener"), windowRemove = vi.spyOn(s.browser, "removeEventListener");
    s.scope.stop(); expect(s.canUse()).toBe(false);
    s.page.visibilityState = "hidden"; s.page.dispatchEvent(new Event("visibilitychange"));
    s.browser.dispatchEvent(new Event("pagehide")); expect(s.suspend).not.toHaveBeenCalled();
    expect(pageRemove).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
    expect(windowRemove).toHaveBeenCalledWith("pagehide", expect.any(Function));
  });
});
