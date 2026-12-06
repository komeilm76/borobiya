import { onScopeDispose, ref, shallowRef, watch, type Ref } from "vue";
import type { GeocodeResult } from "@shared/index";
import { validPoint } from "./saved-places";

/** Explicit, assignment-scoped consent. A selected search hit can NEVER replace the incident. */
export function useMissionSearch(context: {
  session: Ref<string | null>; missionId: Ref<string | null>; verified: Ref<boolean>;
  activate: () => Promise<boolean>;
  addWaypoint: (lat: number, lon: number) => boolean;
}) {
  const pending = shallowRef<{ place: GeocodeResult; session: string; missionId: string } | null>(null);
  const error = ref<string | null>(null), busy = ref(false);
  let generation = 0;
  let disposed = false;
  function cancel(): void { generation++; pending.value = null; error.value = null; busy.value = false; }
  function propose(place: GeocodeResult): boolean {
    cancel();
    if (disposed || !context.session.value || !context.missionId.value || !context.verified.value || !validPoint(place)) return false;
    pending.value = { place: { ...place }, session: context.session.value, missionId: context.missionId.value };
    return true;
  }
  async function confirm(): Promise<boolean> {
    const ticket = pending.value;
    if (!ticket || busy.value || disposed) return false;
    const current = ++generation;
    const valid = () => !disposed && current === generation && pending.value === ticket &&
      context.session.value === ticket.session && context.missionId.value === ticket.missionId && context.verified.value;
    if (!valid()) { cancel(); return false; }
    busy.value = true; error.value = null;
    try {
      const activated = await context.activate();
      if (!valid()) return false;
      if (!activated) { error.value = "مسیر مأموریت هنوز آماده نیست؛ پس از بارگیری محل حادثه دوباره تلاش کنید."; return false; }
      // This boundary stops mission guidance before mutating the intermediate station list.
      if (!context.addWaypoint(ticket.place.lat, ticket.place.lon)) {
        error.value = "ایستگاه افزوده نشد؛ وضعیت مأموریت و سقف ۶ ایستگاه را بررسی کنید. محل حادثه تغییر نکرده است.";
        return false;
      }
      cancel(); return true;
    } catch {
      if (valid()) error.value = "باز کردن مسیر مأموریت ممکن نشد؛ دوباره تلاش کنید. محل حادثه تغییر نکرده است.";
      return false;
    } finally { if (current === generation) busy.value = false; }
  }
  watch([context.session, context.missionId, context.verified], cancel, { flush: "sync" });
  onScopeDispose(() => { disposed = true; cancel(); });
  return { pending, error, busy, propose, confirm, cancel };
}
