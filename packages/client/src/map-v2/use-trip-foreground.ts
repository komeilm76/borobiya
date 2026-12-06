import { onScopeDispose } from "vue";

export interface TripForegroundRuntime {
  page: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener"> | null;
  browser: Pick<Window, "addEventListener" | "removeEventListener"> | null;
}

/** V2-only foreground consent boundary. Visibility restoration never resumes an activity. */
export function useTripForeground(suspend: () => void, runtime: TripForegroundRuntime = {
  page: typeof document === "undefined" ? null : document,
  browser: typeof window === "undefined" ? null : window
}): () => boolean {
  let disposed = false;
  const hidden = () => runtime.page?.visibilityState === "hidden";
  const onBackground = () => { if (!disposed) suspend(); };
  const onVisibility = () => { if (hidden()) onBackground(); };
  runtime.page?.addEventListener("visibilitychange", onVisibility);
  runtime.browser?.addEventListener("pagehide", onBackground);
  onScopeDispose(() => {
    disposed = true;
    runtime.page?.removeEventListener("visibilitychange", onVisibility);
    runtime.browser?.removeEventListener("pagehide", onBackground);
  });
  // Imperative current-state check also fences user/native callbacks queued before the hidden event.
  return () => !disposed && !hidden();
}
