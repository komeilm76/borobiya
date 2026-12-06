import type { InjectionKey } from "vue";

/** App owns these surfaces; the map must never bypass their pending-write checks. */
export const appBackBridge: InjectionKey<{ dismiss: (owner: "sos" | "menu") => boolean }> = Symbol("workspace-app-back");
