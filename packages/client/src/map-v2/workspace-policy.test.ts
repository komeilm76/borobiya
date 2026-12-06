import { describe, expect, it } from "vitest";
import { canPlanTrip, resolveSection, sectionAvailability, sectionReason, type WorkspaceState } from "./workspace-policy";
const idle: WorkspaceState = { role: "user", missionActive: false, assignmentVerified: true, tripActive: false };
describe("V2 workspace safety policy", () => {
  it("defaults to trips only without an assignment", () => {
    expect(resolveSection(undefined, idle)).toBe("trips");
    expect(resolveSection("unknown", { ...idle, missionActive: true })).toBe("missions");
  });
  it("blocks planning but not browsing when assignment cannot be verified", () => {
    const state = { ...idle, assignmentVerified: false };
    expect(canPlanTrip(state)).toBe(false);
    expect(resolveSection("trips", state)).toBe("trips");
    expect(sectionAvailability(state).history).toBe(false);
  });
  it("keeps sharing accessible during trips and missions", () => {
    for (const state of [{ ...idle, tripActive: true }, { ...idle, missionActive: true }]) {
      expect(resolveSection("sharing", state)).toBe("sharing");
      expect(sectionAvailability(state).history).toBe(false);
      expect(canPlanTrip(state)).toBe(false);
    }
  });
  it("gives assignments precedence over late trip state", () => {
    const state = { ...idle, tripActive: true, missionActive: true };
    expect(resolveSection("trips", state)).toBe("missions");
    expect(sectionAvailability(state).missions).toBe(true);
  });
  it("never exposes rescuer controls to an admin", () => {
    const state = { ...idle, role: "admin" };
    expect(resolveSection("missions", state)).toBe("trips");
    expect(sectionReason("missions", state)).toContain("امدادگر");
  });
});
