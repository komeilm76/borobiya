import { onMounted, onScopeDispose } from "vue";
import { createModalIsolation } from "./modal-isolation";

/** Only V2 opts in. Vuetify teleports modal dialogs outside both background roots. */
export function useModalIsolation(): void {
  let stop: (() => void) | undefined;
  onMounted(() => {
    stop = createModalIsolation({
      roots: () => Array.from(document.querySelectorAll<HTMLElement>("#app, .map-sidebar__launcher")),
      dialogs: () => Array.from(document.querySelectorAll<HTMLElement>('.v-overlay--active[role="dialog"][aria-modal="true"]')),
      // MutationObserver already batches DOM writes. Restore before Vue nextTick focus callbacks.
      schedule: callback => callback(),
      observe: changed => {
        const observed = new WeakSet<Element>();
        const observer = new MutationObserver(() => { attachContainers(); changed(); });
        function attachContainers(): void {
          for (const container of document.querySelectorAll(".v-overlay-container")) {
            if (observed.has(container)) continue;
            observed.add(container);
            observer.observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "role", "aria-modal"] });
          }
        }
        // Do not observe map/marker/style changes in the application subtree.
        observer.observe(document.body, { childList: true }); attachContainers();
        return () => observer.disconnect();
      }
    });
  });
  onScopeDispose(() => { stop?.(); });
}
