import { onScopeDispose, ref, watch, type Ref } from "vue";

/** Presentation intent only. The brief owner still authorizes and fences photo URL reads. */
export function useMissionPhotoViewer(options: {
  context: Ref<string | null>; source: Ref<string | null>; loadedAt: Ref<number>; sourceError: Ref<string | null>;
  refresh: () => Promise<void>; focus: () => boolean;
}, now = Date.now) {
  const open = ref(false), opening = ref(false), error = ref<string | null>(null);
  let generation = 0, disposed = false;
  let attempt: Promise<void> | null = null, read: Promise<void> | null = null;
  let returnContext: string | null = null;
  const fresh = () => !!options.source.value && !options.sourceError.value &&
    now() >= options.loadedAt.value && now() - options.loadedAt.value <= 45_000;
  function reset(): void {
    generation++; attempt = null; read = null; returnContext = null;
    open.value = false; opening.value = false; error.value = null;
  }
  function show(): Promise<void> {
    const key = options.context.value;
    if (disposed || !key || !options.source.value || open.value) return Promise.resolve();
    if (attempt) return attempt;
    const current = ++generation;
    returnContext = null;
    const valid = () => !disposed && current === generation && options.context.value === key;
    const task = Promise.resolve().then(async () => {
      if (!valid()) return;
      try {
        if (!fresh()) {
          if (!read) {
            const pending = Promise.resolve().then(() => {
              if (!disposed && options.context.value === key && opening.value) return options.refresh();
            }).finally(() => { if (read === pending) read = null; });
            read = pending;
          }
          await read;
        }
        if (!valid()) return;
        if (fresh()) open.value = true;
        else error.value = "تصویر تازه در دسترس نیست؛ دوباره دریافت کنید.";
      } catch {
        if (valid()) error.value = "دریافت تصویر ممکن نشد؛ دوباره تلاش کنید.";
      } finally {
        if (valid()) { attempt = null; opening.value = false; }
      }
    });
    attempt = task; opening.value = true; error.value = null;
    return task;
  }
  function dismiss(): boolean {
    if (!open.value && !opening.value) return false;
    const wasOpen = open.value;
    generation++; attempt = null; opening.value = false; open.value = false; error.value = null;
    returnContext = wasOpen ? options.context.value : null;
    return true;
  }
  function afterLeave(): boolean {
    if (disposed || open.value || opening.value || !returnContext) return false;
    const key = returnContext; returnContext = null;
    return key === options.context.value && !!options.source.value && options.focus();
  }
  watch(options.context, reset, { flush: "sync" });
  watch([options.source, options.sourceError], ([source, failed]) => { if (!source || failed) reset(); }, { flush: "sync" });
  onScopeDispose(() => { disposed = true; reset(); });
  return { open, opening, error, show, dismiss, afterLeave, discardFocus: () => { returnContext = null; } };
}
