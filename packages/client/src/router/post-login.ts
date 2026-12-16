import { pinia } from "@/stores";
import { useAuthStore } from "@/stores/auth";
import { accountSessionKey } from "@/composables/device-identity";
import type { AssignmentStatus } from "./guards";

/** The app-owned mission manager verifies the server's assignment list for this session. */
export async function checkPostLoginAssignment(): Promise<AssignmentStatus> {
  const auth = useAuthStore(pinia);
  const userId = auth.user?.id;
  const token = auth.accessToken;
  if (!userId || !token || auth.user?.role !== "user") return { verified: false, mission: null };
  const sessionKey = accountSessionKey(userId, token);
  if (!sessionKey) return { verified: false, mission: null };

  // This router module is in the startup graph; defer the GPS publisher until a verified user
  // actually needs the post-login mission check. Never attach it after an account switch.
  let createStore: typeof import("@/stores/rescuer-mission-share").useRescuerMissionShareStore;
  try {
    ({ useRescuerMissionShareStore: createStore } = await import("@/stores/rescuer-mission-share"));
  } catch {
    return { verified: false, mission: null };
  }
  if (accountSessionKey(auth.user?.id ?? null, auth.accessToken) !== sessionKey || auth.user?.role !== "user") {
    return { verified: false, mission: null };
  }
  const share = createStore(pinia);
  await share.refresh();
  // A response for the previous session must never decide the next account's tab.
  if (accountSessionKey(auth.user?.id ?? null, auth.accessToken) !== sessionKey || auth.user?.role !== "user") {
    return { verified: false, mission: null };
  }
  return { verified: share.verified, mission: share.mission };
}
