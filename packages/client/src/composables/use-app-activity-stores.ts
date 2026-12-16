import { computed, shallowRef, watch } from "vue";
import type { Pinia } from "pinia";
import { accountSessionKey } from "./device-identity";
import type { useAuthStore } from "@/stores/auth";
import type { useProposalInboxStore } from "@/stores/proposal-inbox";
import type { useRequesterMissionShareStore } from "@/stores/requester-mission-share";
import type { useRescuerMissionShareStore } from "@/stores/rescuer-mission-share";

type ProposalInboxStore = ReturnType<typeof useProposalInboxStore>;
type RequesterMissionShareStore = ReturnType<typeof useRequesterMissionShareStore>;
type RescuerMissionShareStore = ReturnType<typeof useRescuerMissionShareStore>;

export interface AppActivityStoreFactories {
  proposalInbox: (pinia: Pinia) => ProposalInboxStore;
  missionShare: (pinia: Pinia) => RescuerMissionShareStore;
  requesterShare: (pinia: Pinia) => RequesterMissionShareStore;
}

async function loadUserActivityStoreFactories(): Promise<AppActivityStoreFactories> {
  const [proposalModule, rescuerModule, requesterModule] = await Promise.all([
    import("@/stores/proposal-inbox"),
    import("@/stores/rescuer-mission-share"),
    import("@/stores/requester-mission-share")
  ]);
  return {
    proposalInbox: proposalModule.useProposalInboxStore,
    missionShare: rescuerModule.useRescuerMissionShareStore,
    requesterShare: requesterModule.useRequesterMissionShareStore
  };
}

/**
 * User-only global activity stores are app-scoped so GPS/mission work survives route changes,
 * but loading them in App's static graph penalizes public, auth and admin entry routes. Keep the
 * stores alive in Pinia once opened, and only attach the shell to them for a verified user session.
 */
export function useAppActivityStores(
  auth: ReturnType<typeof useAuthStore>,
  pinia: Pinia,
  loadFactories: () => Promise<AppActivityStoreFactories> = loadUserActivityStoreFactories
) {
  const proposalInbox = shallowRef<ProposalInboxStore | null>(null);
  const missionShare = shallowRef<RescuerMissionShareStore | null>(null);
  const requesterShare = shallowRef<RequesterMissionShareStore | null>(null);
  const identity = computed(() => {
    if (!auth.isAuthenticated || auth.user?.role !== "user" || auth.mustCompleteSecurityQuestions) return null;
    return accountSessionKey(auth.user.id, auth.accessToken);
  });

  let generation = 0;
  let loadingIdentity: string | null = null;
  let loadedIdentity: string | null = null;

  function clearShellReferences(): void {
    proposalInbox.value = null;
    missionShare.value = null;
    requesterShare.value = null;
    loadedIdentity = null;
  }

  function ensureLoaded(): void {
    const requestedIdentity = identity.value;
    if (!requestedIdentity || requestedIdentity === loadedIdentity || requestedIdentity === loadingIdentity) return;
    const requestGeneration = ++generation;
    loadingIdentity = requestedIdentity;

    void loadFactories().then((factories) => {
      // Async chunk completion is not authority: re-check the complete verified session before
      // attaching any of these private activity stores to the app shell.
      if (requestGeneration !== generation || identity.value !== requestedIdentity) return;
      const nextProposalInbox = factories.proposalInbox(pinia);
      const nextMissionShare = factories.missionShare(pinia);
      const nextRequesterShare = factories.requesterShare(pinia);
      if (requestGeneration !== generation || identity.value !== requestedIdentity) return;
      proposalInbox.value = nextProposalInbox;
      missionShare.value = nextMissionShare;
      requesterShare.value = nextRequesterShare;
      loadedIdentity = requestedIdentity;
    }).catch(() => {
      // Leave the stores absent; the heartbeat and subsequent account changes retry the import.
    }).finally(() => {
      if (requestGeneration === generation) loadingIdentity = null;
    });
  }

  watch(identity, () => {
    generation++;
    loadingIdentity = null;
    clearShellReferences();
    ensureLoaded();
  }, { immediate: true, flush: "sync" });

  return { proposalInbox, missionShare, requesterShare, ensureLoaded };
}
