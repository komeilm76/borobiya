import { effectScope, ref } from "vue";
import { describe, expect, it, vi } from "vitest";
import { useSavedPlaceDialogs } from "./use-saved-place-dialogs";
import type { SavedPlace } from "./saved-places";
const home: SavedPlace = { id: "home", label: "خانه", lat: 35.7, lon: 51.4 };
function setup() {
  const scope = effectScope(), context = ref<string | null>("login/origin"), places = ref([{ ...home }]);
  const save = vi.fn(() => true), remove = vi.fn(() => true), focus = vi.fn();
  const api = scope.run(() => useSavedPlaceDialogs({ context, places, save, remove, focus }))!;
  return { scope, context, places, save, remove, focus, api };
}
describe("saved-place dialog presentation", () => {
  it("snapshots create coordinates by value and consumes successful confirmation once", () => {
    const s = setup(), point = { lat: 35, lon: 51 };
    try {
      expect(s.api.open("create", point)).toBe(true); point.lat = 12; s.api.label.value = "پارک";
      expect(s.api.confirm()).toBe(true); expect(s.save).toHaveBeenCalledWith("پارک", { lat: 35, lon: 51 }, undefined);
      expect(s.api.confirm()).toBe(false); expect(s.save).toHaveBeenCalledOnce(); expect(s.api.label.value).toBe("");
      s.api.afterLeave("save"); s.api.afterLeave("save"); expect(s.focus).toHaveBeenCalledOnce();
    } finally { s.scope.stop(); }
  });
  it("admits current IDs only and renames with current coordinates rather than old metadata", () => {
    const s = setup();
    try {
      expect(s.api.open("rename", "missing")).toBe(false); expect(s.api.open("remove", "missing")).toBe(false);
      expect(s.api.open("create", { lat: NaN, lon: 0 })).toBe(false);
      s.api.open("rename", home.id); expect(s.api.label.value).toBe(home.label);
      s.places.value = [{ ...home, lat: 36 }]; s.api.label.value = "کار"; s.api.confirm();
      expect(s.save).toHaveBeenCalledWith("کار", expect.objectContaining({ lat: 36 }), home.id);
    } finally { s.scope.stop(); }
  });
  it("retains draft after failed storage for an explicit retry", () => {
    const s = setup(); s.save.mockReturnValueOnce(false);
    try {
      s.api.open("create", home); s.api.label.value = "مقصد";
      expect(s.api.confirm()).toBe(false); expect(s.api.saveOpen.value).toBe(true); expect(s.api.label.value).toBe("مقصد");
      s.api.afterLeave("save"); expect(s.focus).not.toHaveBeenCalled();
      expect(s.api.confirm()).toBe(true); expect(s.save).toHaveBeenCalledTimes(2);
    } finally { s.scope.stop(); }
  });
  it("dismisses only the named surface, clears drafts, never writes and restores once after leave", () => {
    const s = setup();
    try {
      s.api.open("rename", home.id); s.api.label.value = "لغو";
      expect(s.api.dismiss("remove")).toBe(false); expect(s.api.dismiss("save")).toBe(true);
      expect(s.api.label.value).toBe(""); expect(s.api.current.value).toBeNull(); expect(s.save).not.toHaveBeenCalled();
      expect(s.remove).not.toHaveBeenCalled(); expect(s.focus).not.toHaveBeenCalled();
      s.api.afterLeave("remove"); expect(s.focus).not.toHaveBeenCalled(); s.api.afterLeave("save");
      expect(s.focus).toHaveBeenCalledWith({ action: "rename", id: home.id });
    } finally { s.scope.stop(); }
  });
  it("preserves successful delete focus even when synchronous persistence removes its source", () => {
    const s = setup(); s.remove.mockImplementation(() => { s.places.value = []; return true; });
    try {
      s.api.open("remove", home.id); expect(s.api.confirm()).toBe(true); expect(s.api.confirm()).toBe(false);
      s.api.afterLeave("remove"); expect(s.focus).toHaveBeenCalledWith({ action: "remove", id: home.id });
      expect(s.remove).toHaveBeenCalledOnce();
    } finally { s.scope.stop(); }
  });
  it("keeps a failed delete available for explicit retry", () => {
    const s = setup(); s.remove.mockReturnValueOnce(false);
    try {
      s.api.open("remove", home.id); expect(s.api.confirm()).toBe(false); expect(s.api.removeOpen.value).toBe(true);
      expect(s.api.confirm()).toBe(true); expect(s.remove).toHaveBeenCalledTimes(2);
    } finally { s.scope.stop(); }
  });
  for (const next of [null, "other-login/origin", "login/destination"]) it(`clears and fences stale drafts on context ${next}`, () => {
    const s = setup();
    try {
      s.api.open("create", home); s.api.label.value = "خصوصی"; s.context.value = next;
      expect(s.api.action.value).toBeNull(); expect(s.api.label.value).toBe(""); expect(s.api.confirm()).toBe(false);
      s.api.afterLeave("save"); expect(s.focus).not.toHaveBeenCalled(); expect(s.save).not.toHaveBeenCalled();
      if (!next) expect(s.api.open("create", home)).toBe(false);
    } finally { s.scope.stop(); }
  });
  it("invalidates edits/removal when their saved place disappears", () => {
    const s = setup();
    try {
      for (const kind of ["rename", "remove"] as const) {
        s.places.value = [{ ...home }]; s.api.open(kind, home.id); s.places.value = [];
        expect(s.api.action.value).toBeNull(); expect(s.api.confirm()).toBe(false);
      }
      expect(s.save).not.toHaveBeenCalled(); expect(s.remove).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });
  it("discards focus on superseding dialog, context change or another overlay", () => {
    const s = setup();
    try {
      s.api.open("create", home); s.api.dismiss("save"); s.api.open("remove", home.id); s.api.afterLeave("save");
      expect(s.focus).not.toHaveBeenCalled(); s.api.dismiss("remove"); s.api.discardFocus(); s.api.afterLeave("remove");
      s.api.open("create", home); s.api.dismiss("save"); s.context.value = null; s.context.value = "login/origin";
      s.api.afterLeave("save"); expect(s.focus).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });
  it("blocks reentrant persistence and invalidates return focus across a synchronous context bounce", () => {
    const s = setup();
    try {
      s.save.mockImplementation(() => {
        expect(s.api.confirm()).toBe(false); expect(s.api.open("remove", home.id)).toBe(false);
        s.context.value = null; s.context.value = "login/origin"; return true;
      });
      s.api.open("create", home); s.api.label.value = "کار"; expect(s.api.confirm()).toBe(true);
      expect(s.save).toHaveBeenCalledOnce(); expect(s.api.action.value).toBeNull();
      s.api.afterLeave("save"); expect(s.focus).not.toHaveBeenCalled();
    } finally { s.scope.stop(); }
  });
  it("fences retained open/confirm/leave callbacks after disposal", () => {
    const s = setup(); s.api.open("create", home); s.api.label.value = "خصوصی"; s.scope.stop();
    expect(s.api.open("create", home)).toBe(false); expect(s.api.confirm()).toBe(false);
    expect(s.api.label.value).toBe(""); s.api.afterLeave("save"); expect(s.save).not.toHaveBeenCalled(); expect(s.focus).not.toHaveBeenCalled();
  });
});
