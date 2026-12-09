import { effectScope, ref } from "vue";
import { describe, expect, it, vi } from "vitest";
import { useTripChoices } from "./use-trip-choices";
function setup() {
  const scope = effectScope(), context = ref<string | null>("login/destination"), available = ref(true), loading = ref(false);
  const routes = ref([{ id: "fast" }, { id: "scenic" }]), index = ref(0);
  const choose = vi.fn((next: number) => { index.value = next; }), changeProfile = vi.fn(), focus = vi.fn();
  const api = scope.run(() => useTripChoices({ context, available, loading, routes, index, choose, changeProfile, focus }))!;
  return { scope, context, available, loading, routes, index, choose, changeProfile, focus, api };
}
describe("Trips choice transaction", () => {
  it("previews, rolls back on dismiss and restores focus only after leave once", () => {
    const s = setup(); try {
      expect(s.api.open("routes")).toBe(true); s.api.afterEnter("routes"); expect(s.focus).toHaveBeenCalledWith("routes");
      s.api.preview(1); expect(s.index.value).toBe(1); expect(s.api.dismiss()).toBe(true); expect(s.index.value).toBe(0);
      s.api.afterLeave("transport"); expect(s.focus).toHaveBeenCalledTimes(1);
      s.api.afterLeave("routes"); s.api.afterLeave("routes"); expect(s.focus).toHaveBeenCalledTimes(2);
      expect(s.api.dismiss()).toBe(false);
    } finally { s.scope.stop(); }
  });
  it("accepts once without rolling back and rejects closed callbacks", () => {
    const s = setup(); try {
      s.api.open("routes"); s.api.preview(1); expect(s.api.accept()).toBe(true); expect(s.api.accept()).toBe(false);
      expect(s.api.preview(0)).toBe(false); expect(s.index.value).toBe(1);
    } finally { s.scope.stop(); }
  });
  it("never applies an old index to replacement routes", () => {
    const s = setup(); try {
      s.index.value = 1; s.api.open("routes"); s.api.preview(0); s.choose.mockClear();
      s.routes.value = [{ id: "new-fast" }, { id: "new-other" }];
      expect(s.api.routesOpen.value).toBe(false); expect(s.api.dismiss()).toBe(false); expect(s.api.preview(1)).toBe(false);
      expect(s.choose).not.toHaveBeenCalled(); s.api.afterLeave("routes"); expect(s.focus).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });
  for (const field of ["available", "loading"] as const) it(`rolls back and withdraws on ${field} loss, requiring explicit reopen`, () => {
    const s = setup(); try {
      s.api.open("routes"); s.api.preview(1); s[field].value = field === "loading";
      expect(s.index.value).toBe(0); expect(s.api.panel.value).toBeNull(); expect(s.api.open("routes")).toBe(false);
      expect(s.api.confirmTransport("foot")).toBe(false); s.api.afterLeave("routes"); expect(s.focus).not.toHaveBeenCalled();
      s[field].value = field !== "loading"; expect(s.api.panel.value).toBeNull();
    } finally { s.scope.stop(); }
  });
  it("invalidates changed login/destination without rolling obsolete data back", () => {
    const s = setup(); try {
      s.api.open("routes"); s.api.preview(1); s.choose.mockClear(); s.context.value = "new/destination";
      expect(s.choose).not.toHaveBeenCalled(); expect(s.api.panel.value).toBeNull();
      s.context.value = null; expect(s.api.open("transport")).toBe(false);
    } finally { s.scope.stop(); }
  });
  it("rolls uncommitted previews back when leaving the owning section", () => {
    const s = setup(); s.api.open("routes"); s.api.preview(1); s.scope.stop();
    expect(s.index.value).toBe(0); expect(s.api.open("routes")).toBe(false); expect(s.api.confirmTransport("foot")).toBe(false);
    s.api.afterEnter("routes"); s.api.afterLeave("routes"); expect(s.focus).not.toHaveBeenCalled();
  });
  it("restores the original before switching mutually exclusive panels and changes transport once", () => {
    const s = setup(); try {
      s.api.open("routes"); s.api.preview(1); s.api.open("transport"); expect(s.index.value).toBe(0);
      expect(s.api.routesOpen.value).toBe(false); expect(s.api.transportOpen.value).toBe(true);
      expect(s.api.confirmTransport("bad" as "foot")).toBe(false); expect(s.api.confirmTransport("foot")).toBe(true);
      expect(s.api.confirmTransport("bicycle")).toBe(false); expect(s.changeProfile).toHaveBeenCalledExactlyOnceWith("foot");
    } finally { s.scope.stop(); }
  });
  it("rejects invalid indices, empty routes, superseded enters and superseded/competing focus", () => {
    const s = setup(); try {
      s.api.open("routes"); for (const bad of [-1, 2, NaN, 0.5]) expect(s.api.preview(bad)).toBe(false);
      s.api.dismiss(); s.api.open("transport"); s.api.afterEnter("routes"); s.api.afterLeave("routes"); expect(s.focus).not.toHaveBeenCalled();
      s.api.dismiss(); s.api.discardFocus(); s.api.afterLeave("transport"); expect(s.focus).not.toHaveBeenCalled();
      s.routes.value = []; expect(s.api.open("routes")).toBe(false);
    } finally { s.scope.stop(); }
  });
  it("does not open a new panel if rollback synchronously replaces its context", () => {
    const s = setup(); try {
      s.api.open("routes"); s.api.preview(1);
      s.choose.mockImplementation(next => { s.index.value = next; s.context.value = "replacement"; });
      expect(s.api.open("transport")).toBe(false); expect(s.api.panel.value).toBeNull();
    } finally { s.scope.stop(); }
  });

  it("retains explicit transport-completion focus across its own asynchronous route response", () => {
    const s = setup(); try {
      s.api.open("transport"); s.api.confirmTransport("foot");
      s.loading.value = true; s.routes.value = [{ id: "walk" }]; s.loading.value = false;
      s.api.afterLeave("transport"); expect(s.focus).toHaveBeenCalledExactlyOnceWith("plan");
    } finally { s.scope.stop(); }
  });

  it("does not issue old close focus if rollback replaces the context synchronously", () => {
    const s = setup(); try {
      s.api.open("routes"); s.api.preview(1);
      s.choose.mockImplementation(next => { s.index.value = next; s.context.value = "replacement"; });
      s.api.dismiss(); s.api.afterLeave("routes"); expect(s.focus).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });
  it("does not return transport focus after context disappears and recovers inside confirmation", () => {
    const s = setup(); try {
      s.changeProfile.mockImplementation(() => { s.context.value = null; s.context.value = "login/destination"; });
      s.api.open("transport"); s.api.confirmTransport("foot"); s.api.afterLeave("transport");
      expect(s.focus).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });

});
