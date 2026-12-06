import { effectScope, ref } from "vue";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UserSearchResult } from "@shared/index";
import type { useLiveCompanions } from "@/composables/use-live-companions";
import { useCompanionDetail } from "./use-companion-detail";
const reads = vi.hoisted(() => ({ profile: vi.fn(), place: vi.fn() }));
vi.mock("@/api/location", () => ({ searchUsers: reads.profile }));
vi.mock("@/api/geocoding", () => ({ reversePlace: reads.place }));
beforeEach(() => vi.clearAllMocks());
describe("V2 companion selection authorization", () => {
  it("discards in-flight profile/address replies when the grant is revoked", async () => {
    let profile!: (value: unknown) => void, place!: (value: unknown) => void;
    reads.profile.mockImplementation(() => new Promise(resolve => { profile = resolve; }));
    reads.place.mockImplementation(() => new Promise(resolve => { place = resolve; }));
    const registry = ref<Record<string, unknown>>({ peer: { fix: { observedAtMs: 10 } } });
    const peers = ref([{ userId: "peer", name: "Companion", position: [51, 35], stale: false }]);
    const live = { registry, peers } as unknown as ReturnType<typeof useLiveCompanions>;
    const scope = effectScope(); const token = ref<string | null>("fixture");
    const detail = scope.run(() => useCompanionDetail(live, token, ref(true)))!;
    try {
      detail.id.value = "peer";
      expect(reads.profile).toHaveBeenCalledOnce(); expect(detail.peer.value).not.toBeNull();
      registry.value = {};
      profile({ items: [{ id: "peer" } as UserSearchResult] }); place({ city: "old address" });
      await Promise.resolve(); await Promise.resolve();
      expect(detail.id.value).toBeNull(); expect(detail.profile.value).toBeNull(); expect(detail.place.value).toBeNull();
    } finally { scope.stop(); }
  });
  for (const boundary of ["visibility", "token"] as const) {
    it(`clears selection and rejects late replies after ${boundary} revocation`, async () => {
      let resolveProfile!: (result: unknown) => void;
      reads.profile.mockImplementation(() => new Promise(resolve => { resolveProfile = resolve; }));
      reads.place.mockResolvedValue(null);
      const live = { registry: ref({ peer: { fix: { observedAtMs: null } } }),
        peers: ref([{ userId: "peer", name: "Companion", position: [51, 35], stale: true }]) } as unknown as ReturnType<typeof useLiveCompanions>;
      const scope = effectScope(), token = ref<string | null>("fixture"), visible = ref(true);
      const detail = scope.run(() => useCompanionDetail(live, token, visible))!;
      try {
        detail.id.value = "peer"; expect(detail.profileLoading.value).toBe(true);
        if (boundary === "visibility") visible.value = false; else token.value = null;
        expect(detail.id.value).toBeNull(); expect(detail.peer.value).toBeNull();
        resolveProfile({ items: [{ id: "peer" }] }); await Promise.resolve(); await Promise.resolve();
        expect(detail.profile.value).toBeNull(); expect(detail.place.value).toBeNull(); expect(detail.profileLoading.value).toBe(false);
      } finally { scope.stop(); }
    });
  }

});
