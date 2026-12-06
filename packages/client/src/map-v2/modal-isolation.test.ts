import { describe, expect, it, vi } from "vitest";
import { createModalIsolation } from "./modal-isolation";
function element(inert = false) { return { inert, contains: () => false } as unknown as HTMLElement; }
function setup() {
  const app = element(), launcher = element(), dialog = element();
  let roots = [app, launcher], dialogs: HTMLElement[] = [], notify!: () => void;
  const queued: (() => void)[] = [], disconnect = vi.fn();
  const stop = createModalIsolation({ roots: () => roots, dialogs: () => dialogs,
    observe: changed => { notify = changed; return disconnect; }, schedule: callback => queued.push(callback) });
  return { app, launcher, dialog, stop, notify: () => notify(), queued, disconnect,
    roots: (value: HTMLElement[]) => { roots = value; }, dialogs: (value: HTMLElement[]) => { dialogs = value; },
    flush: () => { while (queued.length) queued.shift()!(); } };
}
describe("V2 scoped modal background isolation", () => {
  it("coalesces overlay updates and keeps both roots inert until the final modal closes", () => {
    const s = setup();
    try {
      expect(s.app.inert).toBe(false);
      s.dialogs([s.dialog]); s.notify(); s.notify(); expect(s.queued).toHaveLength(1); s.flush();
      expect(s.app.inert).toBe(true); expect(s.launcher.inert).toBe(true);
      s.dialogs([element()]); s.notify(); s.flush(); expect(s.app.inert).toBe(true);
      s.dialogs([]); s.notify(); s.flush(); expect(s.app.inert).toBe(false); expect(s.launcher.inert).toBe(false);
    } finally { s.stop(); }
  });
  it("preserves pre-existing inert state and restores roots removed or replaced while modal", () => {
    const s = setup();
    try {
      s.launcher.inert = true; s.dialogs([s.dialog]); s.notify(); s.flush();
      s.roots([s.app]); s.notify(); s.flush(); expect(s.launcher.inert).toBe(true);
      const replacement = element(); s.roots([replacement]); s.notify(); s.flush();
      expect(s.app.inert).toBe(false); expect(replacement.inert).toBe(true);
      s.dialogs([]); s.notify(); s.flush(); expect(replacement.inert).toBe(false);
    } finally { s.stop(); }
  });
  it("never makes an active modal's ancestor or an in-modal root inert", () => {
    const s = setup();
    try {
      s.app.contains = other => other === s.dialog; s.dialog.contains = other => other === s.launcher;
      s.dialogs([s.dialog]); s.notify(); s.flush(); expect(s.app.inert).toBe(false); expect(s.launcher.inert).toBe(false);
    } finally { s.stop(); }
  });
  it("supports already-batched synchronous observation so restoration precedes focus callbacks", () => {
    const root = element(), dialog = element(); let active = true, notify!: () => void;
    const stop = createModalIsolation({ roots: () => [root], dialogs: () => active ? [dialog] : [],
      observe: changed => { notify = changed; return () => {}; }, schedule: callback => callback() });
    try {
      expect(root.inert).toBe(true); active = false; notify(); expect(root.inert).toBe(false);
      active = true; notify(); expect(root.inert).toBe(true);
    } finally { stop(); }
    expect(root.inert).toBe(false);
  });
  it("restores owned values and rejects queued notifications after scope disposal", () => {
    const s = setup(); s.dialogs([s.dialog]); s.notify(); s.flush(); expect(s.app.inert).toBe(true);
    s.notify(); s.stop(); expect(s.disconnect).toHaveBeenCalledOnce(); expect(s.app.inert).toBe(false);
    s.flush(); s.notify(); expect(s.app.inert).toBe(false); expect(s.queued).toHaveLength(0);
  });
});
