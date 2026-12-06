import { computed, onScopeDispose, ref, shallowRef, watch, type Ref } from "vue";
import type { ReverseGeocodeResult, UserSearchResult } from "@shared/index";
import type { useLiveCompanions } from "@/composables/use-live-companions";
import { searchUsers } from "@/api/location";
import { reversePlace } from "@/api/geocoding";

/** Selection is a current inbound grant, not a public search result. */
export function useCompanionDetail(live: ReturnType<typeof useLiveCompanions>, token: Ref<string | null>, visible: Ref<boolean>) {
  let disposed = false;
  const id = ref<string | null>(null);
  const peer = computed(() => !disposed && id.value && visible.value && live.registry.value[id.value]
    ? live.peers.value.find(item => item.userId === id.value) ?? null : null);
  const observedAt = computed(() => peer.value && id.value ? live.registry.value[id.value]?.fix?.observedAtMs ?? null : null);
  const profile = shallowRef<UserSearchResult | null>(null), place = shallowRef<ReverseGeocodeResult | null>(null);
  const profileLoading = ref(false), profileFailed = ref(false), placeLoading = ref(false), placeFailed = ref(false);
  let profileRead: AbortController | null = null, placeRead: AbortController | null = null;
  async function loadProfile(): Promise<void> {
    profileRead?.abort(); profileRead = null; profile.value = null; profileFailed.value = false; profileLoading.value = false;
    const selected = peer.value, bearer = token.value;
    if (disposed || !selected || !bearer || selected.name.length < 2 || selected.name.length > 30) return;
    const request = new AbortController(); profileRead = request; profileLoading.value = true;
    try {
      const result = await searchUsers({ q: selected.name, sort: "username", limit: 20 }, bearer, request.signal);
      if (profileRead === request && peer.value?.userId === selected.userId && token.value === bearer)
        profile.value = result.items.find(item => item.id === selected.userId) ?? null;
    } catch { if (profileRead === request && !request.signal.aborted) profileFailed.value = true; }
    finally { if (profileRead === request) { profileRead = null; profileLoading.value = false; } }
  }
  async function loadPlace(): Promise<void> {
    placeRead?.abort(); placeRead = null; place.value = null; placeFailed.value = false; placeLoading.value = false;
    const selected = peer.value; if (disposed || !selected) return;
    const key = `${selected.userId}:${selected.position.join()}`;
    const request = new AbortController(); placeRead = request; placeLoading.value = true;
    try {
      const result = await reversePlace({ lat: selected.position[1], lon: selected.position[0] }, request.signal);
      const current = peer.value;
      if (placeRead === request && current && key === `${current.userId}:${current.position.join()}`) place.value = result;
    } catch { if (placeRead === request && !request.signal.aborted) placeFailed.value = true; }
    finally { if (placeRead === request) { placeRead = null; placeLoading.value = false; } }
  }
  watch(() => peer.value && `${peer.value.userId}:${peer.value.name}`, () => { void loadProfile(); }, { flush: "sync" });
  watch(() => peer.value && `${peer.value.userId}:${peer.value.position.join()}`, () => { void loadPlace(); }, { flush: "sync" });
  watch(token, () => { id.value = null; }, { flush: "sync" });
  watch(peer, value => { if (!value) id.value = null; }, { flush: "sync" });
  onScopeDispose(() => {
    disposed = true;
    profileRead?.abort(); placeRead?.abort(); profileRead = null; placeRead = null;
    id.value = null; profile.value = null; place.value = null;
    profileLoading.value = false; placeLoading.value = false; profileFailed.value = false; placeFailed.value = false;
  });
  return { id, peer, observedAt, profile, place, profileLoading, profileFailed, placeLoading, placeFailed, loadProfile, loadPlace };
}
