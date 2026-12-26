import { nextTick, watch, type WatchSource } from "vue";

/**
 * Shared phone-sheet measurement for the map workspaces.
 *
 * The trip/navigation guidance card, the point-route sheets and the mission
 * dock each park the floating map rails (SOS, Search, compass, recenter)
 * above a bottom sheet. Every site measures the visible sheet, publishes the
 * result as a `--bb-map-*-sheet-height` custom property on the root element,
 * re-measures on resize, and removes the property on teardown — this module
 * owns that lifecycle once; callers supply only their gates, element id,
 * variable name and measure mode.
 */

export type SheetMeasureMode = "height" | "to-bottom";

export interface SheetRectLike {
  readonly height: number;
  readonly top: number;
}

/**
 * Pure measure math: whole CSS pixels, clamped at zero so a sheet measured
 * while transiently off-viewport can never publish a negative length into
 * the `calc(var(--bb-map-*-sheet-height) + …)` rail offsets.
 */
export function measureSheetPx(mode: SheetMeasureMode, viewportHeight: number, rect: SheetRectLike): number {
  const raw = mode === "height" ? rect.height : viewportHeight - rect.top;
  return Math.max(0, Math.ceil(raw));
}

export interface SheetHeightVarOptions {
  /** Watch sources that restart measurement; cleanup removes the CSS variable. */
  sources: readonly WatchSource[];
  /** Gate re-checked before the watcher starts and on every measure. */
  active: () => boolean;
  /** Resolved fresh on every measure, so same-tick sheet swaps stay correct. */
  elementId: () => string;
  variable: string;
  mode?: SheetMeasureMode;
  /** Vue ticks to wait before the first measure. Sheet swaps need two. */
  ticks?: 1 | 2;
  /** Also re-measure on window resize (rotation / safe-area changes). */
  resize?: boolean;
  /** Skip measuring rects the caller considers not-yet-laid-out. */
  acceptRect?: (rect: DOMRect) => boolean;
  /** Runs after each successful measure (e.g. refocusing a guidance camera). */
  onMeasure?: (px: number) => void;
}

export interface SheetHeightVarHandle {
  /** Re-measure now (the layout-change callback of route sheets). */
  measure: () => void;
}

export function useSheetHeightVar(options: SheetHeightVarOptions): SheetHeightVarHandle {
  const root = document.documentElement;
  const measure = (): void => {
    if (!options.active()) {
      root.style.removeProperty(options.variable);
      return;
    }
    const element = document.getElementById(options.elementId());
    if (!element) return;
    const rect = element.getBoundingClientRect();
    if (options.acceptRect && !options.acceptRect(rect)) return;
    const px = measureSheetPx(options.mode ?? "height", window.innerHeight, rect);
    root.style.setProperty(options.variable, `${px}px`);
    options.onMeasure?.(px);
  };

  watch(options.sources, async (_values, _previous, onCleanup) => {
    let disposed = false;
    let observer: ResizeObserver | undefined;
    let onResize: (() => void) | undefined;
    onCleanup(() => {
      disposed = true;
      observer?.disconnect();
      if (onResize) window.removeEventListener("resize", onResize);
      root.style.removeProperty(options.variable);
    });
    if (!options.active()) return;
    for (let tick = 0; tick < (options.ticks ?? 1); tick++) await nextTick();
    if (disposed) return;
    const element = document.getElementById(options.elementId());
    if (!element) return;
    measure();
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(measure);
      observer.observe(element);
    }
    if (options.resize) {
      onResize = measure;
      window.addEventListener("resize", onResize);
    }
  }, { flush: "post" });

  return { measure };
}
