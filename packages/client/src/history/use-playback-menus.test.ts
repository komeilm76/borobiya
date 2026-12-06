import { effectScope, ref } from "vue";
import { describe, expect, it, vi } from "vitest";
import { usePlaybackMenus } from "./use-playback-menus";
function setup(managed = true) {
  const scope = effectScope(), options = { managed: ref(managed), active: ref(true), grantAvailable: ref(true), speedAvailable: ref(true), focus: vi.fn() };
  const menus = scope.run(() => usePlaybackMenus(options))!;
  return { scope, options, menus };
}
describe("History nested select menu ownership", () => {
  for (const kind of ["grant", "speed"] as const) it(`dismisses only the ${kind} menu and focuses its field once after leave`, () => {
    const s = setup(), model = s.menus[`${kind}Open`], props = s.menus[`${kind}Props`].value!;
    try {
      expect(props).toMatchObject({ closeOnBack: false, "data-v2-secondary": "" });
      expect(s.menus.dismiss()).toBe(false); model.value = true;
      expect(s.menus.dismiss()).toBe(true); expect(model.value).toBe(false);
      expect(s.options.focus).not.toHaveBeenCalled(); expect(s.menus.dismiss()).toBe(false);
      props.onAfterLeave(); props.onAfterLeave(); expect(s.options.focus).toHaveBeenCalledExactlyOnceWith(kind);
    } finally { s.scope.stop(); }
  });
  it("leaves legacy native Back and focus handling untouched", () => {
    const s = setup(false);
    try {
      expect(s.menus.grantProps.value).toBeUndefined(); expect(s.menus.speedProps.value).toBeUndefined();
      s.menus.speedOpen.value = true; expect(s.menus.dismiss()).toBe(false); expect(s.menus.speedOpen.value).toBe(true);
      s.menus.speedOpen.value = false; expect(s.options.focus).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });
  it("never restores old focus after opening another menu or reopening the same menu", () => {
    const s = setup();
    try {
      s.menus.grantOpen.value = true; s.menus.dismiss(); s.menus.speedOpen.value = true;
      s.menus.grantProps.value!.onAfterLeave(); expect(s.options.focus).not.toHaveBeenCalled(); expect(s.menus.speedOpen.value).toBe(true);
      s.menus.dismiss(); s.menus.speedOpen.value = true; s.menus.speedProps.value!.onAfterLeave();
      expect(s.options.focus).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });
  for (const boundary of ["active", "grantAvailable", "speedAvailable"] as const) it(`closes unavailable ${boundary} state without stale focus after recovery`, () => {
    const s = setup(), kind = boundary === "grantAvailable" ? "grant" : "speed";
    try {
      s.menus[`${kind}Open`].value = true; s.options[boundary].value = false;
      expect(s.menus[`${kind}Open`].value).toBe(false); expect(s.menus.dismiss()).toBe(false);
      s.menus[`${kind}Open`].value = true; expect(s.menus[`${kind}Open`].value).toBe(false);
      s.options[boundary].value = true; s.menus[`${kind}Props`].value!.onAfterLeave(); expect(s.options.focus).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });
  it("fences leave callbacks and retained open/dismiss calls after disposal", () => {
    const s = setup(), afterLeave = s.menus.speedProps.value!.onAfterLeave;
    s.menus.speedOpen.value = true; s.menus.dismiss(); s.scope.stop();
    afterLeave(); s.menus.speedOpen.value = true;
    expect(s.menus.speedOpen.value).toBe(false); expect(s.menus.dismiss()).toBe(false); expect(s.options.focus).not.toHaveBeenCalled();
  });
  it("restores focus for framework Escape/selection closure, not just explicit Back dismissal", () => {
    const s = setup();
    try {
      s.menus.speedOpen.value = true; s.menus.speedOpen.value = false;
      s.menus.speedProps.value!.onAfterLeave(); expect(s.options.focus).toHaveBeenCalledExactlyOnceWith("speed");
    } finally { s.scope.stop(); }
  });
  it("invalidates pending focus when an already-closing field disappears and returns", () => {
    const s = setup();
    try {
      s.menus.grantOpen.value = true; s.menus.dismiss();
      s.options.grantAvailable.value = false; s.options.grantAvailable.value = true;
      s.menus.grantProps.value!.onAfterLeave(); expect(s.options.focus).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });

});
