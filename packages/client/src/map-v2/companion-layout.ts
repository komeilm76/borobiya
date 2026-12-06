import type { CompanionMapPeer } from "@/live/companion-locations";

export type CompanionEdge = "top" | "bottom" | "left" | "right";
export interface CompanionRect { left: number; right: number; top: number; bottom: number }
export interface CompanionControl {
  key: string; peers: readonly CompanionMapPeer[]; x: number; y: number; edge: CompanionEdge | null;
}
export const companionEdgeNames = { top: "بالا", bottom: "پایین", left: "چپ", right: "راست" } as const;
export const companionEdgeArrows = { top: "↑", bottom: "↓", left: "←", right: "→" } as const;

/** Centers of 144×60 controls; reserve the actual mobile dock and desktop tool lane. */
export function companionMapRect(width: number, height: number, dockTop = height): CompanionRect | null {
  const rect = { left: 80, right: width - (width < 800 ? 80 : 152), top: 118,
    bottom: Math.min(height - 48, dockTop - 42) };
  return Object.values(rect).every(Number.isFinite) && rect.right >= rect.left && rect.bottom >= rect.top ? rect : null;
}

/** Screen-space grouping only: never change a peer's geographic position or freshness. */
export function layoutCompanions(projected: readonly { peer: CompanionMapPeer; x: number; y: number }[], rect: CompanionRect): CompanionControl[] {
  let groups: CompanionControl[] = projected.filter(p => Number.isFinite(p.x) && Number.isFinite(p.y))
    .sort((a, b) => a.peer.userId.localeCompare(b.peer.userId)).map(({ peer, x, y }) => {
      const dx = x < rect.left ? rect.left - x : x > rect.right ? x - rect.right : 0;
      const dy = y < rect.top ? rect.top - y : y > rect.bottom ? y - rect.bottom : 0;
      const edge: CompanionEdge | null = dy && dy / Math.max(1, rect.bottom - rect.top) >= dx / Math.max(1, rect.right - rect.left)
        ? y < rect.top ? "top" : "bottom" : dx ? x < rect.left ? "left" : "right" : null;
      return { key: peer.userId, peers: [peer], x: Math.max(rect.left, Math.min(rect.right, x)),
        y: Math.max(rect.top, Math.min(rect.bottom, y)), edge };
    });
  // Recheck centroids after merging: separate clusters must not hide each other's hit targets.
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let a = 0; a < groups.length; a++) for (let b = a + 1; b < groups.length; b++) {
      const first = groups[a]!, second = groups[b]!;
      if (Math.abs(first.x - second.x) >= 150 || Math.abs(first.y - second.y) >= 68) continue;
      const peers = [...first.peers, ...second.peers].sort((x, y) => x.userId.localeCompare(y.userId));
      const count = peers.length;
      groups[a] = { key: JSON.stringify(peers.map(peer => peer.userId)), peers,
        x: (first.x * first.peers.length + second.x * second.peers.length) / count,
        y: (first.y * first.peers.length + second.y * second.peers.length) / count,
        // A mixed group opens a chooser; never promise a single direction for it.
        edge: first.edge === second.edge ? first.edge : null };
      groups = groups.filter((_, index) => index !== b); merged = true; break outer;
    }
  }
  return groups;
}
