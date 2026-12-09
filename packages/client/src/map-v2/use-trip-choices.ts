import { computed, onScopeDispose, ref, watch, type Ref } from "vue";
import type { TransportProfile } from "@/api/mission-routing";
type Panel = "routes" | "transport";
/** V2 presentation transaction; route fetching, navigation and profile policy remain domain-owned. */
export function useTripChoices<T>(options: {
  context: Ref<string | null>; available: Ref<boolean>; loading: Ref<boolean>; routes: Ref<T[]>; index: Ref<number>;
  choose: (index: number) => void; changeProfile: (profile: TransportProfile) => void;
  focus: (panel: Panel | "plan") => void;
}) {
  const panel = ref<Panel | null>(null);
  let disposed = false, contextEpoch = 0;
  let snapshot: { context: string; routes: T[]; index: number; route: T } | null = null;
  let restore: { context: string; panel: Panel } | null = null;
  const allowed = () => !disposed && !!options.context.value && options.available.value;
  function close(rollback: boolean, focus: boolean): boolean {
    const previous = panel.value, saved = snapshot, context = options.context.value, epoch = contextEpoch;
    panel.value = null; snapshot = null; restore = null;
    if (!previous) return false;
    if (rollback && saved && saved.context === options.context.value && saved.routes === options.routes.value &&
      saved.route === options.routes.value[saved.index]) options.choose(saved.index);
    if (focus && allowed() && epoch === contextEpoch && context === options.context.value) restore = { context: context!, panel: previous };
    return true;
  }
  function open(next: Panel): boolean {
    if (!allowed() || options.loading.value) return false;
    const index = options.index.value, route = options.routes.value[index];
    if (next === "routes" && (route === undefined || !Number.isInteger(index))) return false;
    const epoch = contextEpoch, routes = options.routes.value;
    close(true, false);
    if (!allowed() || options.loading.value || epoch !== contextEpoch || routes !== options.routes.value) return false;
    if (next === "routes") snapshot = { context: options.context.value!, routes: options.routes.value, index: options.index.value, route: options.routes.value[options.index.value]! };
    restore = null; panel.value = next; return true;
  }
  function preview(index: number): boolean {
    if (!allowed() || options.loading.value || panel.value !== "routes" || !snapshot || snapshot.routes !== options.routes.value ||
      !Number.isInteger(index) || index < 0 || index >= options.routes.value.length) return false;
    options.choose(index); return true;
  }
  function accept(): boolean {
    if (!allowed() || options.loading.value || panel.value !== "routes" || !snapshot || snapshot.routes !== options.routes.value) return false;
    return close(false, true);
  }
  function confirmTransport(profile: TransportProfile): boolean {
    if (!allowed() || options.loading.value || panel.value !== "transport" || !["car", "bicycle", "foot"].includes(profile)) return false;
    const context = options.context.value, epoch = contextEpoch;
    close(false, false); options.changeProfile(profile);
    if (allowed() && epoch === contextEpoch && options.context.value === context) restore = { context: context!, panel: "transport" };
    return true;
  }
  function afterEnter(next: Panel): void { if (allowed() && panel.value === next) options.focus(next); }
  function afterLeave(previous: Panel): void {
    if (!restore || restore.panel !== previous) return;
    const ticket = restore; restore = null;
    if (allowed() && !panel.value && ticket.context === options.context.value) options.focus("plan");
  }
  watch(options.context, () => { contextEpoch++; close(false, false); restore = null; }, { flush: "sync" });
  watch(options.routes, () => { if (panel.value) { close(false, false); restore = null; } }, { flush: "sync" });
  watch(options.available, available => { if (!available) { close(true, false); restore = null; } }, { flush: "sync" });
  watch(options.loading, loading => { if (loading && panel.value) { close(true, false); restore = null; } }, { flush: "sync" });
  onScopeDispose(() => { disposed = true; close(true, false); restore = null; });
  return { panel, routesOpen: computed(() => panel.value === "routes"), transportOpen: computed(() => panel.value === "transport"),
    open, preview, accept, confirmTransport, dismiss: () => !disposed && close(true, true), afterEnter, afterLeave,
    discardFocus: () => { restore = null; } };
}
