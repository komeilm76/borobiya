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

  for (const pending of [false, true]) it(`clears private refs and rejects retained retry callbacks after disposal (pending=${pending})`, async () => {
    let resolveProfile!: (value: unknown) => void, resolvePlace!: (value: unknown) => void;
    if (pending) {
      reads.profile.mockImplementation(() => new Promise(resolve => { resolveProfile = resolve; }));
      reads.place.mockImplementation(() => new Promise(resolve => { resolvePlace = resolve; }));
    } else {
      reads.profile.mockResolvedValue({ items: [{ id: "peer", username: "Private profile" }] });
      reads.place.mockResolvedValue({ city: "Private address" });
    }
    const live = { registry: ref({ peer: { fix: { observedAtMs: 123 } } }),
      peers: ref([{ userId: "peer", name: "Companion", position: [51, 35], stale: false }]) } as unknown as ReturnType<typeof useLiveCompanions>;
    const scope = effectScope(), detail = scope.run(() => useCompanionDetail(live, ref("fixture"), ref(true)))!;
    detail.id.value = "peer"; await Promise.resolve(); await Promise.resolve();
    if (!pending) { expect(detail.profile.value).not.toBeNull(); expect(detail.place.value).not.toBeNull(); }
    const profileSignal = reads.profile.mock.calls[0]![2] as AbortSignal;
    const placeSignal = reads.place.mock.calls[0]![1] as AbortSignal;
    scope.stop(); expect(detail.peer.value).toBeNull(); expect(detail.observedAt.value).toBeNull();
    expect(detail.profile.value).toBeNull(); expect(detail.place.value).toBeNull();
    if (pending) {
      expect(profileSignal.aborted).toBe(true); expect(placeSignal.aborted).toBe(true);
      resolveProfile({ items: [{ id: "peer" }] }); resolvePlace({ city: "Late private address" });
    }
    detail.id.value = "peer"; await detail.loadProfile(); await detail.loadPlace();
    expect(reads.profile).toHaveBeenCalledOnce(); expect(reads.place).toHaveBeenCalledOnce();
    expect(detail.peer.value).toBeNull(); expect(detail.observedAt.value).toBeNull();
    expect(detail.profile.value).toBeNull(); expect(detail.place.value).toBeNull();
    expect(detail.profileLoading.value).toBe(false); expect(detail.placeLoading.value).toBe(false);
  });

});
