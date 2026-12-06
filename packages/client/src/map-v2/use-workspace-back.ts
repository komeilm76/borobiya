import { onScopeDispose, watch, type Ref } from "vue";
import { onBeforeRouteLeave, onBeforeRouteUpdate } from "vue-router";
import { isWorkspaceBack } from "./workspace-back";

type BackResult = boolean | (() => void);
function listenForRestore(callback: () => void): () => void {
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
}
/** Query-changing dismissals run only AFTER the aborted pop restores history. */
export function useWorkspaceBack(options: { routeKey: Ref<string>; enabled: Ref<boolean>; dismiss: () => BackResult },
  position: () => unknown = () => window.history.state?.position, listen = listenForRestore) {
  let committed = position();
  let afterRestore: (() => void) | undefined;
  const stopListening = listen(() => {
    if (!afterRestore || position() !== committed) return;
    const action = afterRestore; afterRestore = undefined;
    if (options.enabled.value) action();
  });
  watch(options.routeKey, () => { committed = position(); afterRestore = undefined; }, { flush: "post" });
  function guard(): false | undefined {
    if (!options.enabled.value || !isWorkspaceBack(position(), committed)) return;
    const result = options.dismiss();
    if (!result) return;
    if (typeof result === "function") afterRestore = result;
    return false;
  }
  onBeforeRouteLeave(guard);
  onBeforeRouteUpdate(guard);
  onScopeDispose(() => { afterRestore = undefined; stopListening(); });
}
