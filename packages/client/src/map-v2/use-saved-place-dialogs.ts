import { computed, onScopeDispose, ref, watch, type Ref } from "vue";
import { validPoint, type SavedPlace } from "./saved-places";

type Action = "create" | "rename" | "remove";
export type SavedPlaceFocus = { action: Action; id: string | null };
/** Local presentation only; persistence, routing and GPS retain their existing owners. */
export function useSavedPlaceDialogs(options: {
  context: Ref<string | null>; places: Ref<SavedPlace[]>;
  save: (label: string, point: { lat: number; lon: number }, id?: string) => boolean;
  remove: (id: string) => boolean; focus: (target: SavedPlaceFocus) => void;
}) {
  const action = ref<Action | null>(null), label = ref("");
  const id = ref<string | null>(null);
  let point: { lat: number; lon: number } | null = null, disposed = false, confirming = false, epoch = 0;
  let restore: { context: string; target: SavedPlaceFocus } | null = null;
  function reset(): void { action.value = null; label.value = ""; id.value = null; point = null; restore = null; }
  const current = computed(() => options.places.value.find(place => place.id === id.value) ?? null);
  function open(next: Action, input?: { lat: number; lon: number } | string): boolean {
    if (disposed || confirming || !options.context.value) return false;
    const place = typeof input === "string" ? options.places.value.find(place => place.id === input) : null;
    const location = next === "create" && typeof input === "object" ? input : place;
    if (!location || !validPoint(location) || next !== "create" && !place) return false;
    reset(); point = { lat: location.lat, lon: location.lon }; id.value = place?.id ?? null;
    label.value = place?.label ?? ""; action.value = next; return true;
  }
  function dismiss(surface: "save" | "remove"): boolean {
    if (disposed || !action.value || (action.value === "remove") !== (surface === "remove")) return false;
    const context = options.context.value, target = { action: action.value, id: id.value };
    reset(); if (context) restore = { context, target }; return true;
  }
  function confirm(): boolean {
    const context = options.context.value, kind = action.value;
    if (disposed || confirming || !context || !kind || !point || kind !== "create" && !current.value) return false;
    const target = { action: kind, id: id.value };
    const currentEpoch = epoch;
    confirming = true;
    try {
      const success = kind === "remove" ? options.remove(current.value!.id) :
        options.save(label.value, kind === "rename" ? current.value! : point, kind === "rename" ? current.value!.id : undefined);
      if (success && !disposed && currentEpoch === epoch && context === options.context.value) { reset(); restore = { context, target }; }
      return success;
    } finally { confirming = false; }
  }
  function afterLeave(surface: "save" | "remove"): void {
    if (!restore || (restore.target.action === "remove") !== (surface === "remove")) return;
    const ticket = restore; restore = null;
    if (!disposed && !action.value && ticket.context === options.context.value) options.focus(ticket.target);
  }
  watch(options.context, () => { epoch++; reset(); }, { flush: "sync" });
  watch(current, place => { if (action.value && action.value !== "create" && !place) reset(); }, { flush: "sync" });
  onScopeDispose(() => { disposed = true; epoch++; reset(); });
  return { action, label, current, open, dismiss, confirm, afterLeave, discardFocus: () => { restore = null; },
    saveOpen: computed(() => action.value === "create" || action.value === "rename"),
    removeOpen: computed(() => action.value === "remove") };
}
