import { createPinia } from "pinia";
import { effectScope, reactive } from "vue";
import { describe, expect, it, vi } from "vitest";
import type { useAuthStore } from "@/stores/auth";
import type { AppActivityStoreFactories } from "./use-app-activity-stores";
import { useAppActivityStores } from "./use-app-activity-stores";

function fakeFactories(marker: object): AppActivityStoreFactories {
  return {
    proposalInbox: () => marker as never,
    missionShare: () => marker as never,
    requesterShare: () => marker as never
  };
}

function createAuth() {
  return reactive({
    isAuthenticated: false,
    user: null as { id: string; role: "user" } | null,
    accessToken: null as string | null,
    mustCompleteSecurityQuestions: false
  }) as unknown as ReturnType<typeof useAuthStore>;
}

function authenticate(auth: ReturnType<typeof useAuthStore>, id: string | null): void {
  const mutable = auth as unknown as {
    isAuthenticated: boolean;
    user: { id: string; role: "user" } | null;
    accessToken: string | null;
  };
  mutable.isAuthenticated = Boolean(id);
  mutable.user = id ? { id, role: "user" } : null;
  mutable.accessToken = id ? `token-${id}` : null;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

describe("useAppActivityStores", () => {
  it("does not load user-only activity stores for guests and detaches them on logout", async () => {
    const auth = createAuth();
    const factories = fakeFactories({ ready: true });
    const load = vi.fn(async () => factories);
    const scope = effectScope();
    const activity = scope.run(() => useAppActivityStores(auth, createPinia(), load))!;

    expect(load).not.toHaveBeenCalled();
    expect(activity.proposalInbox.value).toBeNull();
    authenticate(auth, "user-a");
    await vi.waitFor(() => expect(activity.proposalInbox.value).toBeTruthy());
    expect(load).toHaveBeenCalledTimes(1);
    expect(activity.missionShare.value).toBe(activity.proposalInbox.value);
    expect(activity.requesterShare.value).toBe(activity.proposalInbox.value);

    authenticate(auth, null);
    expect(activity.proposalInbox.value).toBeNull();
    expect(activity.missionShare.value).toBeNull();
    expect(activity.requesterShare.value).toBeNull();
    scope.stop();
  });

  it("discards a delayed module load when the authenticated account changes", async () => {
    const auth = createAuth();
    const first = deferred<AppActivityStoreFactories>();
    const second = deferred<AppActivityStoreFactories>();
    let attempt = 0;
    const load = vi.fn(() => [first, second][attempt++]!.promise);
    const scope = effectScope();
    const activity = scope.run(() => useAppActivityStores(auth, createPinia(), load))!;
    const formerAccount = { owner: "user-a" };
    const currentAccount = { owner: "user-b" };

    authenticate(auth, "user-a");
    expect(load).toHaveBeenCalledTimes(1);
    authenticate(auth, "user-b");
    expect(load).toHaveBeenCalledTimes(2);
    first.resolve(fakeFactories(formerAccount));
    await Promise.resolve();
    await Promise.resolve();
    expect(activity.proposalInbox.value).toBeNull();

    second.resolve(fakeFactories(currentAccount));
    await vi.waitFor(() => expect(activity.proposalInbox.value).toBe(currentAccount));
    expect(activity.missionShare.value).toBe(currentAccount);
    expect(activity.requesterShare.value).toBe(currentAccount);
    scope.stop();
  });
});
