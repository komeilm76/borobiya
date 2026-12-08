import { effectScope, ref } from "vue";
import { describe, expect, it, vi } from "vitest";
import { useMissionPhotoViewer } from "./use-mission-photo-viewer";
function deferred() {
  let resolve!: () => void, reject!: (error: Error) => void;
  const promise = new Promise<void>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function setup() {
  const scope = effectScope(), context = ref<string | null>("mission/login"), source = ref<string | null>("/photo/one");
  const loadedAt = ref(100_000), sourceError = ref<string | null>(null), focus = vi.fn(() => true);
  const refresh = vi.fn(async () => { source.value = "/photo/two"; loadedAt.value = 100_000; });
  const api = scope.run(() => useMissionPhotoViewer({ context, source, loadedAt, sourceError, refresh, focus }, () => 100_000))!;
  return { scope, context, source, loadedAt, sourceError, focus, refresh, api };
}
describe("mission incident-photo presentation intent", () => {
  it("opens a fresh thumbnail without rereading it and restores focus only once after leave", async () => {
    const s = setup();
    try {
      await s.api.show(); expect(s.api.open.value).toBe(true); expect(s.refresh).not.toHaveBeenCalled();
      expect(s.api.afterLeave()).toBe(false); expect(s.focus).not.toHaveBeenCalled();
      expect(s.api.dismiss()).toBe(true); expect(s.focus).not.toHaveBeenCalled();
      expect(s.api.afterLeave()).toBe(true); expect(s.focus).toHaveBeenCalledOnce();
      expect(s.api.afterLeave()).toBe(false); expect(s.api.dismiss()).toBe(false);
    } finally { s.scope.stop(); }
  });
  it("coalesces stale opening clicks and requires a successfully refreshed current source", async () => {
    const s = setup(), held = deferred(); s.loadedAt.value = 0;
    s.refresh.mockImplementation(async () => { await held.promise; s.source.value = "/photo/new"; s.loadedAt.value = 100_000; });
    try {
      const first = s.api.show(); expect(s.api.show()).toBe(first);
      await Promise.resolve(); expect(s.api.opening.value).toBe(true); expect(s.api.open.value).toBe(false);
      held.resolve(); await first;
      expect(s.refresh).toHaveBeenCalledOnce(); expect(s.api.open.value).toBe(true); expect(s.api.opening.value).toBe(false);
    } finally { s.scope.stop(); }
  });
  it("never reopens on a late refresh after dismissal, but a fresh explicit open can use the new thumbnail", async () => {
    const s = setup(), held = deferred(); s.loadedAt.value = 0;
    s.refresh.mockImplementation(async () => { await held.promise; s.loadedAt.value = 100_000; });
    try {
      const task = s.api.show(); await Promise.resolve(); await Promise.resolve(); expect(s.refresh).toHaveBeenCalledOnce();
      expect(s.api.dismiss()).toBe(true);
      expect(s.api.opening.value).toBe(false); held.resolve(); await task;
      expect(s.api.open.value).toBe(false); expect(s.api.afterLeave()).toBe(false); expect(s.focus).not.toHaveBeenCalled();
      await s.api.show(); expect(s.api.open.value).toBe(true); expect(s.refresh).toHaveBeenCalledOnce();
    } finally { s.scope.stop(); }
  });
  it("can join an outstanding read for a new explicit intent without resurrecting the canceled intent", async () => {
    const s = setup(), held = deferred(); s.loadedAt.value = 0;
    s.refresh.mockImplementation(async () => { await held.promise; s.loadedAt.value = 100_000; });
    try {
      const old = s.api.show(); await Promise.resolve(); await Promise.resolve(); expect(s.refresh).toHaveBeenCalledOnce();
      s.api.dismiss(); const current = s.api.show();
      expect(current).not.toBe(old); held.resolve(); await old; await current;
      expect(s.api.open.value).toBe(true); expect(s.refresh).toHaveBeenCalledOnce(); expect(s.focus).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });
  for (const failure of ["stale", "future", "missing", "failed", "throw"] as const) it(`does not open a ${failure} refreshed source`, async () => {
    const s = setup(); s.loadedAt.value = 0;
    s.refresh.mockImplementation(async () => {
      if (failure === "throw") throw new Error("offline");
      if (failure === "missing") s.source.value = null;
      if (failure === "failed") s.sourceError.value = "expired";
      s.loadedAt.value = failure === "future" ? 101_000 : 0;
    });
    try {
      await s.api.show(); expect(s.api.open.value).toBe(false); expect(s.api.opening.value).toBe(false);
      expect(s.api.afterLeave()).toBe(false); expect(s.focus).not.toHaveBeenCalled();
      if (["stale", "future", "throw"].includes(failure)) expect(s.api.error.value).toBeTruthy();
    } finally { s.scope.stop(); }
  });
  it("closes on source removal/error and discards old focus", async () => {
    const s = setup();
    try {
      await s.api.show(); s.api.dismiss(); s.source.value = null;
      expect(s.api.afterLeave()).toBe(false); expect(s.focus).not.toHaveBeenCalled();
      s.source.value = "/photo/new"; await s.api.show(); s.sourceError.value = "expired";
      expect(s.api.open.value).toBe(false); expect(s.api.afterLeave()).toBe(false);
    } finally { s.scope.stop(); }
  });
  it("suppresses old return focus after a superseding open or another overlay takes ownership", async () => {
    const s = setup();
    try {
      await s.api.show(); s.api.dismiss(); await s.api.show(); expect(s.api.afterLeave()).toBe(false);
      s.api.dismiss(); s.api.discardFocus(); expect(s.api.afterLeave()).toBe(false); expect(s.focus).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });
  for (const changed of ["hidden", "mission/login"] as const) it(`fences late refresh, visible state and focus when context becomes ${changed}`, async () => {
    const s = setup(), held = deferred(); s.loadedAt.value = 0;
    s.refresh.mockImplementation(async () => { await held.promise; s.loadedAt.value = 100_000; });
    try {
      const task = s.api.show(); await Promise.resolve(); s.context.value = changed === "hidden" ? null : "replacement";
      held.resolve(); await task;
      expect(s.api.open.value).toBe(false); expect(s.api.opening.value).toBe(false); expect(s.api.afterLeave()).toBe(false);
      expect(s.focus).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });
  it("does not start a queued refresh after its context disappears before HTTP setup", async () => {
    const s = setup(); s.loadedAt.value = 0;
    try {
      const task = s.api.show(); await Promise.resolve(); s.context.value = null;
      await task; expect(s.refresh).not.toHaveBeenCalled(); expect(s.api.open.value).toBe(false);
    } finally { s.scope.stop(); }
  });
  it("drops a previous context's pending read so a new context can verify independently", async () => {
    const s = setup(), held = deferred(); s.loadedAt.value = 0;
    s.refresh.mockImplementationOnce(() => held.promise);
    try {
      const old = s.api.show(); await Promise.resolve(); await Promise.resolve(); s.context.value = "new";
      await s.api.show(); expect(s.refresh).toHaveBeenCalledTimes(2); expect(s.api.open.value).toBe(true);
      held.resolve(); await old; expect(s.api.open.value).toBe(true); expect(s.api.opening.value).toBe(false);
    } finally { s.scope.stop(); }
  });
  it("fences retained callbacks and a held refresh after disposal", async () => {
    const s = setup(), held = deferred(); s.loadedAt.value = 0; s.refresh.mockReturnValue(held.promise);
    const task = s.api.show(); await Promise.resolve(); await Promise.resolve(); expect(s.refresh).toHaveBeenCalledOnce();
    s.scope.stop(); held.resolve(); await task;
    await s.api.show(); expect(s.api.open.value).toBe(false); expect(s.api.opening.value).toBe(false);
    expect(s.api.afterLeave()).toBe(false); expect(s.api.dismiss()).toBe(false); expect(s.focus).not.toHaveBeenCalled();
    expect(s.refresh).toHaveBeenCalledOnce();
  });
});
