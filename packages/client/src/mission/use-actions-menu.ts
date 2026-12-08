import { computed, onScopeDispose, ref, watch, type Ref } from "vue";

/** Presentation only: the mission desk remains the authority for cancellation. */
export function useMissionActionsMenu(options: {
  managed: Ref<boolean>; active: Ref<boolean>; context: Ref<string | null>; available: Ref<boolean>;
  focus: () => void;
}) {
  const opened = ref(false);
  let disposed = false, openedFor: string | null = null, returnFor: string | null = null;
  const allowed = () => options.active.value && !!options.context.value && options.available.value;
  function reset(): void { opened.value = false; openedFor = null; returnFor = null; }
  function close(restore: boolean): void {
    returnFor = restore ? openedFor : null; opened.value = false; openedFor = null;
  }
  const open = computed({ get: () => opened.value, set: (value: boolean) => {
    if (disposed) return;
    if (value) {
      if (options.managed.value && !allowed()) return;
      returnFor = null; openedFor = options.context.value; opened.value = true;
    } else if (opened.value) close(true);
  } });
  function dismiss(): boolean {
    if (disposed || !options.managed.value || !opened.value) return false;
    close(true); return true;
  }
  function select(action: () => void): boolean {
    if (disposed || !options.managed.value || !opened.value || !allowed() || openedFor !== options.context.value) return false;
    close(false); action(); return true;
  }
  function afterLeave(): void {
    const context = returnFor; returnFor = null;
    if (!disposed && options.managed.value && !opened.value && context && context === options.context.value && allowed()) options.focus();
  }
  watch(options.context, reset, { flush: "sync" });
  watch(options.managed, reset, { flush: "sync" });
  watch([options.active, options.available], () => {
    if (options.managed.value && !allowed()) reset();
  }, { flush: "sync" });
  onScopeDispose(() => { disposed = true; reset(); });
  return { open, dismiss, select, afterLeave, discardFocus: () => { returnFor = null; } };
}
