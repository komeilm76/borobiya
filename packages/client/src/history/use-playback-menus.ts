import { computed, onScopeDispose, ref, watch, type Ref } from "vue";

type PlaybackMenu = "grant" | "speed";
/** Presentation-only ownership for the two known nested History select menus. */
export function usePlaybackMenus(options: {
  managed: Ref<boolean>; active: Ref<boolean>; grantAvailable: Ref<boolean>; speedAvailable: Ref<boolean>;
  focus: (menu: PlaybackMenu) => void;
}) {
  const open = ref<PlaybackMenu | null>(null);
  let restore: PlaybackMenu | null = null, disposed = false;
  const available = (menu: PlaybackMenu) => menu === "grant" ? options.grantAvailable.value : options.speedAvailable.value;
  function reset(): void { restore = null; open.value = null; }
  function model(menu: PlaybackMenu) {
    return computed({ get: () => open.value === menu, set: (value: boolean) => {
      if (disposed || options.managed.value && (!options.active.value || !available(menu))) return;
      if (value) { restore = null; open.value = menu; }
      else if (open.value === menu) { restore = menu; open.value = null; }
    } });
  }
  function afterLeave(menu: PlaybackMenu): void {
    if (restore !== menu) return;
    restore = null;
    if (!disposed && options.managed.value && options.active.value && !open.value && available(menu)) options.focus(menu);
  }
  function menuProps(menu: PlaybackMenu) {
    return computed(() => options.managed.value ? {
      closeOnBack: false, "data-v2-secondary": "", onAfterLeave: () => afterLeave(menu)
    } : undefined);
  }
  function dismiss(): boolean {
    if (disposed || !options.managed.value || !options.active.value || !open.value) return false;
    restore = open.value; open.value = null; return true;
  }
  watch([options.managed, options.active, options.grantAvailable, options.speedAvailable], () => {
    if (options.managed.value && (!options.active.value || open.value && !available(open.value))) reset();
    if (!options.managed.value || restore && !available(restore)) restore = null;
  }, { flush: "sync" });
  onScopeDispose(() => { disposed = true; reset(); });
  return { grantOpen: model("grant"), speedOpen: model("speed"), grantProps: menuProps("grant"), speedProps: menuProps("speed"), dismiss };
}
