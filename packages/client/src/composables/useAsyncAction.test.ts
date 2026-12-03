import { describe, expect, it } from "vitest";
import { useAsyncAction } from "./useAsyncAction";

describe("useAsyncAction", () => {
  it("tracks loading and returns the resolved value on success", async () => {
    const state = useAsyncAction(async (value: number) => value * 2);
    const pending = state.run(21);
    expect(state.loading.value).toBe(true);
    expect(state.error.value).toBeNull();

    await expect(pending).resolves.toBe(42);
    expect(state.loading.value).toBe(false);
    expect(state.error.value).toBeNull();
  });

  it("captures formatted errors and clears them on reset", async () => {
    const state = useAsyncAction(
      async () => {
        throw new Error("boom");
      },
      (err) => `failed: ${(err as Error).message}`
    );

    await expect(state.run()).resolves.toBeUndefined();
    expect(state.loading.value).toBe(false);
    expect(state.error.value).toBe("failed: boom");

    state.reset();
    expect(state.error.value).toBeNull();
  });
});
