import { describe, expect, it } from "vitest";
import type { CompanionMapPeer } from "@/live/companion-locations";
import { companionMapRect, layoutCompanions } from "./companion-layout";
const peer = (id: string): CompanionMapPeer => ({ userId: id, name: id, position: [51.4, 35.7], stale: true });
const rect = { left: 80, right: 1000, top: 118, bottom: 700 };
describe("V2 companion control layout", () => {
  it("keeps phone/landscape controls clear of the dock and within the viewport", () => {
    for (const [width, height, dockTop] of [[320, 568, 480], [390, 844, 740], [844, 390, 390]]) {
      const area = companionMapRect(width!, height!, dockTop!)!;
      expect(area.left - 72).toBeGreaterThanOrEqual(0); expect(area.right + 72).toBeLessThanOrEqual(width!);
      expect(area.top - 30).toBeGreaterThanOrEqual(80); expect(area.bottom + 30).toBeLessThan(dockTop!);
    }
    expect(companionMapRect(100, 100)).toBeNull(); expect(companionMapRect(NaN, 800)).toBeNull();
  });
  it("groups overlapping controls deterministically without mutating geographic data", () => {
    const points = [{ peer: peer("b"), x: 300, y: 300 }, { peer: peer("a"), x: 305, y: 302 }, { peer: peer("c"), x: 800, y: 600 }];
    const before = JSON.stringify(points), controls = layoutCompanions(points, rect);
    expect(controls).toEqual(layoutCompanions([...points].reverse(), rect));
    expect(controls).toHaveLength(2); expect(controls[0]!.peers.map(p => p.userId)).toEqual(["a", "b"]);
    expect(JSON.stringify(points)).toBe(before); expect(controls[0]!.peers[0]!.stale).toBe(true);
  });
  it("provides a bounded directional control on all four edges and drops invalid projections", () => {
    for (const [x, y, edge] of [[500, -1e6, "top"], [500, 1e6, "bottom"], [-1e6, 400, "left"], [1e6, 400, "right"]] as const) {
      const control = layoutCompanions([{ peer: peer("p"), x, y }], rect)[0]!;
      expect(control.edge).toBe(edge); expect(control.x).toBeGreaterThanOrEqual(rect.left); expect(control.x).toBeLessThanOrEqual(rect.right);
      expect(control.y).toBeGreaterThanOrEqual(rect.top); expect(control.y).toBeLessThanOrEqual(rect.bottom);
    }
    expect(layoutCompanions([{ peer: peer("bad"), x: Infinity, y: 200 }], rect)).toEqual([]);
  });
  it("leaves no overlapping control targets for a maximum-sized grant snapshot", () => {
    const controls = layoutCompanions(Array.from({ length: 100 }, (_, i) => ({ peer: peer(String(i)), x: (i * 173) % 1500 - 200, y: (i * 97) % 1000 - 100 })), rect);
    expect(controls.flatMap(control => control.peers)).toHaveLength(100);
    for (let a = 0; a < controls.length; a++) for (let b = a + 1; b < controls.length; b++) {
      expect(Math.abs(controls[a]!.x - controls[b]!.x) >= 150 || Math.abs(controls[a]!.y - controls[b]!.y) >= 68).toBe(true);
    }
  });
});
