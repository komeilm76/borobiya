import { ref } from "vue";
import { describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ preference: null as unknown as ReturnType<typeof ref<"reduce" | "no-preference">> }));
vi.mock("@vueuse/core", () => ({ usePreferredReducedMotion: () => state.preference }));
import { useMotion, useReducedMotion } from "./useMotion";
import { motion } from "@/styles/tokens";
describe("boolean motion preference adapter", () => {
  it("does not treat the truthy no-preference string as reduced motion", () => {
    state.preference = ref("no-preference");
    const result = useMotion(), reduced = useReducedMotion();
    expect(reduced.value).toBe(false); expect(result.shouldAnimate.value).toBe(true);
    expect(result.duration("standard").value).toBe(motion.durations.standard);
    expect(result.transitionName("map").value).toBe("map");
    state.preference.value = "reduce";
    expect(reduced.value).toBe(true); expect(result.shouldAnimate.value).toBe(false);
    expect(result.duration().value).toBe(motion.durations.instant); expect(result.transitionName("map").value).toBeUndefined();
    state.preference.value = "no-preference";
    expect(result.transitionName("map").value).toBe("map");
  });
});
