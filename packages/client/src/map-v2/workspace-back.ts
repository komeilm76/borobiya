export type WorkspaceBackOwner = "trip" | "mission" | "secondary" | "offer" | "search" | "nearby" | "stop" | "sos" | "menu" | "native" | "none";
export interface WorkspaceOverlay { zIndex: number; owner: string | null; surface?: string | null }

function highestOverlay(overlays: readonly WorkspaceOverlay[]): WorkspaceOverlay | undefined {
  let top: WorkspaceOverlay | undefined;
  for (const overlay of overlays) if (!top || (Number.isFinite(overlay.zIndex) ? overlay.zIndex : 0) >=
    (Number.isFinite(top.zIndex) ? top.zIndex : 0)) top = overlay;
  return top;
}
function overlayOwner(top: WorkspaceOverlay | undefined): WorkspaceBackOwner {
  if (!top) return "none";
  switch (top.owner) {
    case "trip": case "mission": case "secondary": case "offer": case "search": case "nearby": case "stop": case "sos": case "menu": return top.owner;
    default: return "native";
  }
}
/** The latest overlay wins ties. Unknown owners must retain their native dismissal. */
export function topWorkspaceOverlay(overlays: readonly WorkspaceOverlay[]): { owner: WorkspaceBackOwner; surface: string | null } {
  const top = highestOverlay(overlays);
  return { owner: overlayOwner(top), surface: top?.surface ?? null };
}
export function workspaceBackTarget(): { owner: WorkspaceBackOwner; surface: string | null } {
  return topWorkspaceOverlay(Array.from(document.querySelectorAll<HTMLElement>(".v-overlay--active:not(.v-tooltip):not(.v-snackbar)"))
    .map(element => ({ zIndex: Number(getComputedStyle(element).zIndex), owner: element.getAttribute("data-v2-back") ??
      (element.hasAttribute("data-v2-secondary") ? "secondary" : null), surface: element.getAttribute("data-v2-surface") })));
}
export function isWorkspaceBack(position: unknown, committed: unknown): boolean {
  return typeof position === "number" && Number.isFinite(position) && typeof committed === "number" &&
    Number.isFinite(committed) && position < committed;
}
