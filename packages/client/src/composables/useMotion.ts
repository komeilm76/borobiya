import { computed, type ComputedRef } from "vue";
import { usePreferredReducedMotion } from "@vueuse/core";
import { motion, type MotionDurationName, type MotionEasingName } from "@/styles/tokens";

/**
 * Shared motion preference for the client.
 *
 * Components should ask this composable for a duration/transition name instead
 * of reading `matchMedia` directly. When the user prefers reduced motion, the
 * composable reports the instant duration and no named transition; CSS still
 * has a global reduced-motion guard as a second line of defense.
 */
export function useReducedMotion() {
  const preference = usePreferredReducedMotion();
  return computed(() => preference.value === "reduce");
}

export function useMotion() {
  const reducedMotion = useReducedMotion();

  const shouldAnimate = computed(() => !reducedMotion.value);

  function duration(name: MotionDurationName = "standard"): ComputedRef<string> {
    return computed(() => (reducedMotion.value ? motion.durations.instant : motion.durations[name]));
  }

  function easing(name: MotionEasingName = "standard"): ComputedRef<string> {
    return computed(() => motion.easings[name]);
  }

  function transitionName(name = "page-fade"): ComputedRef<string | undefined> {
    return computed(() => (reducedMotion.value ? undefined : name));
  }

  return {
    reducedMotion,
    shouldAnimate,
    duration,
    easing,
    transitionName
  };
}
