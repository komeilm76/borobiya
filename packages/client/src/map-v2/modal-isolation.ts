export interface ModalIsolationRuntime {
  roots: () => HTMLElement[];
  dialogs: () => HTMLElement[];
  observe: (changed: () => void) => () => void;
  schedule: (callback: () => void) => void;
}

/** Scope-owned background isolation, not dialog dismissal. Never own a modal's ancestor. */
export function createModalIsolation(runtime: ModalIsolationRuntime): () => void {
  const previous = new Map<HTMLElement, boolean>();
  let disposed = false, queued = false;
  function restore(root: HTMLElement): void {
    root.inert = previous.get(root)!;
    previous.delete(root);
  }
  function sync(): void {
    const roots = runtime.roots(), dialogs = runtime.dialogs();
    for (const root of previous.keys()) if (!roots.includes(root)) restore(root);
    for (const root of roots) {
      const isolate = dialogs.length > 0 && !dialogs.some(dialog => root.contains(dialog) || dialog.contains(root));
      if (isolate) {
        if (!previous.has(root)) previous.set(root, root.inert);
        root.inert = true;
      } else if (previous.has(root)) restore(root);
    }
  }
  const stop = runtime.observe(() => {
    if (disposed || queued) return;
    queued = true;
    runtime.schedule(() => { queued = false; if (!disposed) sync(); });
  });
  sync();
  return () => {
    disposed = true; stop();
    for (const root of previous.keys()) restore(root);
  };
}
