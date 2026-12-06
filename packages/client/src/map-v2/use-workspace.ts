import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import { useRescuerMissionShareStore } from "@/stores/rescuer-mission-share";
import { useProposalInboxStore } from "@/stores/proposal-inbox";
import { mapTripSession } from "@/map/trip-session";
import { workspaceTabQuery } from "@/map/workspace-tab-query";
import type { MapMode } from "@/map/map-mode-policy";
import { canPlanTrip, resolveSection, sectionAvailability } from "./workspace-policy";

export function useWorkspace() {
  const auth = useAuthStore();
  const assignment = useRescuerMissionShareStore();
  const inbox = useProposalInboxStore();
  const route = useRoute(); const router = useRouter();
  const confirmed = ref<string | null>(null);
  watch([() => assignment.mission?.id, () => inbox.acceptedMissionId], ([id, accepted]) => {
    if (id && id === accepted) confirmed.value = id;
  }, { immediate: true, flush: "sync" });
  const missionActive = computed(() => !!assignment.mission || !!inbox.acceptedMissionId && inbox.acceptedMissionId !== confirmed.value);
  const state = computed(() => ({ role: auth.user?.role, missionActive: missionActive.value,
    assignmentVerified: auth.user?.role !== "user" || assignment.verified, tripActive: mapTripSession.navigating.value }));
  const mode = computed(() => resolveSection(route.query.tab, state.value));
  function choose(section: MapMode): void {
    if (sectionAvailability(state.value)[section]) void router.replace({ query: workspaceTabQuery(route.query, section), hash: route.hash });
  }
  watch(() => inbox.acceptedMissionId, id => { if (id && auth.user?.role === "user") choose("missions"); }, { flush: "post" });
  watch(() => auth.user?.id, () => { confirmed.value = null; }, { flush: "sync" });
  return { state, mode, choose, missionActive, canPlan: computed(() => canPlanTrip(state.value)), assignment };
}
