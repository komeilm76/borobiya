import { effectScope, ref } from "vue";
import { describe, expect, it, vi } from "vitest";
import { useMissionActionsMenu } from "./use-actions-menu";
function setup() {
  const scope = effectScope(), managed = ref(true), active = ref(true), context = ref<string | null>("mission-one"), available = ref(true);
  const focus = vi.fn(), action = vi.fn();
  const menu = scope.run(() => useMissionActionsMenu({ managed, active, context, available, focus }))!;
  return { scope, managed, active, context, available, focus, action, menu };
}
describe("mission more-actions presentation", () => {
  it("dismisses only an open menu and restores its current control once after leave", () => {
    const s = setup();
    try {
      expect(s.menu.dismiss()).toBe(false); s.menu.open.value = true;
      s.menu.afterLeave(); expect(s.focus).not.toHaveBeenCalled();
      expect(s.menu.dismiss()).toBe(true); expect(s.menu.open.value).toBe(false); expect(s.focus).not.toHaveBeenCalled();
      s.menu.afterLeave(); s.menu.afterLeave(); expect(s.focus).toHaveBeenCalledOnce(); expect(s.action).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });
  it("restores framework-driven Escape/close but not a superseded or discarded focus ticket", () => {
    const s = setup();
    try {
      s.menu.open.value = true; s.menu.open.value = false; s.menu.afterLeave(); expect(s.focus).toHaveBeenCalledOnce();
      s.menu.open.value = true; s.menu.dismiss(); s.menu.open.value = true; s.menu.afterLeave(); expect(s.focus).toHaveBeenCalledOnce();
      s.menu.dismiss(); s.menu.discardFocus(); s.menu.afterLeave(); expect(s.focus).toHaveBeenCalledOnce();
    } finally { s.scope.stop(); }
  });
  it("consumes explicit selection once and never returns menu focus over the new dialog", () => {
    const s = setup();
    try {
      s.menu.open.value = true;
      expect(s.menu.select(s.action)).toBe(true); expect(s.action).toHaveBeenCalledOnce(); expect(s.menu.open.value).toBe(false);
      expect(s.menu.select(s.action)).toBe(false); s.menu.afterLeave(); expect(s.focus).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });
  for (const state of ["active", "available", "context"] as const) it(`withdraws on ${state} loss, fences retained callbacks, and requires explicit reopen on recovery`, () => {
    const s = setup();
    try {
      s.menu.open.value = true;
      if (state === "context") s.context.value = null; else s[state].value = false;
      expect(s.menu.open.value).toBe(false); s.menu.open.value = true; expect(s.menu.open.value).toBe(false);
      expect(s.menu.select(s.action)).toBe(false); s.menu.afterLeave(); expect(s.focus).not.toHaveBeenCalled();
      if (state === "context") s.context.value = "mission-one"; else s[state].value = true;
      expect(s.menu.open.value).toBe(false); s.menu.afterLeave(); expect(s.focus).not.toHaveBeenCalled();
      s.menu.open.value = true; expect(s.menu.select(s.action)).toBe(true); expect(s.action).toHaveBeenCalledOnce();
    } finally { s.scope.stop(); }
  });
  it("does not restore a lost ticket after availability recovers before leave", () => {
    const s = setup();
    try {
      s.menu.open.value = true; s.menu.dismiss(); s.available.value = false; s.available.value = true;
      s.menu.afterLeave(); expect(s.focus).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });
  it("does not transfer an open menu or old focus to a replacement mission", () => {
    const s = setup();
    try {
      s.menu.open.value = true; s.menu.dismiss(); s.context.value = "mission-two";
      s.menu.afterLeave(); expect(s.focus).not.toHaveBeenCalled(); expect(s.menu.select(s.action)).toBe(false);
      s.menu.open.value = true; expect(s.menu.select(s.action)).toBe(true);
    } finally { s.scope.stop(); }
  });
  it("leaves native Back and native focus to opt-out callers", () => {
    const s = setup();
    try {
      s.managed.value = false; s.active.value = false; s.available.value = false;
      s.menu.open.value = true; expect(s.menu.open.value).toBe(true); expect(s.menu.dismiss()).toBe(false);
      expect(s.menu.select(s.action)).toBe(false); s.menu.open.value = false; s.menu.afterLeave(); expect(s.focus).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });
  it("does not change a native caller's open state when only managed availability inputs change", () => {
    const s = setup();
    try {
      s.managed.value = false; s.menu.open.value = true;
      s.available.value = false; s.active.value = false;
      expect(s.menu.open.value).toBe(true); s.menu.afterLeave(); expect(s.focus).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });
  it("fences retained open/selection/leave callbacks after disposal", () => {
    const s = setup(); s.menu.open.value = true; s.menu.dismiss(); s.scope.stop();
    s.menu.open.value = true; expect(s.menu.open.value).toBe(false); expect(s.menu.dismiss()).toBe(false);
    expect(s.menu.select(s.action)).toBe(false); s.menu.afterLeave(); expect(s.focus).not.toHaveBeenCalled(); expect(s.action).not.toHaveBeenCalled();
  });
});
