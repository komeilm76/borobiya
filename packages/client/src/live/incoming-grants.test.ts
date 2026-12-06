import { describe, expect, it } from "vitest";
import { incomingGrantActive, incomingGrantExpiry, nextIncomingExpiry } from "./incoming-grants";
const now = Date.parse("2026-12-06T12:00:00Z");
describe("incoming companion grant lifetime", () => {
  it("keeps permanent and legacy metadata-less rows but never a revoked row", () => {
    expect(incomingGrantActive({}, now)).toBe(true);
    expect(incomingGrantActive({ mode: "permanent", expiresAt: null }, now)).toBe(true);
    expect(incomingGrantActive({ mode: "permanent", isRevoked: true }, now)).toBe(false);
  });
  it("uses a strict expiry boundary without a freshness grace period", () => {
    const row = { mode: "timed", expiresAt: new Date(now + 1200).toISOString() };
    expect(incomingGrantActive(row, now + 1199)).toBe(true);
    expect(incomingGrantActive(row, now + 1200)).toBe(false);
    expect(incomingGrantActive(row, now + 1201)).toBe(false);
  });
  it("fails closed on declared timed grants without valid expiry and invalid clocks", () => {
    for (const expiresAt of [null, undefined, "not-a-date", ""]) expect(incomingGrantActive({ mode: "timed", expiresAt }, now)).toBe(false);
    expect(incomingGrantActive({ mode: "permanent", expiresAt: "invalid" }, now)).toBe(false);
    expect(incomingGrantActive({}, NaN)).toBe(false);
    expect(incomingGrantActive({}, Infinity)).toBe(false);
  });
  it("selects one earliest deadline and ignores revoked/permanent/malformed rows", () => {
    const early = new Date(now + 10).toISOString(), later = new Date(now + 50).toISOString();
    expect(nextIncomingExpiry([{ expiresAt: later }, {}, { expiresAt: early }, { expiresAt: "invalid" },
      { expiresAt: new Date(now - 1).toISOString(), isRevoked: true }])).toBe(now + 10);
    expect(nextIncomingExpiry([{}, { expiresAt: null }])).toBeNull();
    expect(incomingGrantExpiry({ expiresAt: early })).toBe(now + 10);
  });
});
