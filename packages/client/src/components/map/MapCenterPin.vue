<template>
  <!-- The graphic is an actual clone of MapLibre's draggable default marker.
       Its native 14px offset places the geographic tip at the camera center. -->
  <div class="map-center-pin" :style="{
    color: MAP_SELECTION_PIN_COLOR,
    '--map-pin-x': position ? `${position.x}px` : '50%',
    '--map-pin-y': position ? `${position.y}px` : '50%'
  }" aria-hidden="true">
    <span class="map-selection-pin__target" />
    <span ref="symbol" class="map-center-pin__symbol" />
  </div>
</template>

<script setup lang="ts">
import { ref, toRefs, watch } from "vue";
import type { Marker } from "maplibre-gl";
import { cloneSelectionPinSvg, MAP_SELECTION_PIN_COLOR } from "@/map/selection-pin";

const props = defineProps<{ markerClass: typeof Marker | null; position?: { x: number; y: number } | null }>();
const { position } = toRefs(props);
const symbol = ref<HTMLElement | null>(null);
watch([() => props.markerClass, symbol], ([MarkerClass, host]) => {
  if (!host) return;
  // MapCanvas loads MapLibre lazily. No pin can be selected until it is ready;
  // when it arrives, use exactly the same SVG that its draggable marker uses.
  const svg = MarkerClass ? cloneSelectionPinSvg(MarkerClass) : null;
  host.replaceChildren(...(svg ? [svg] : []));
}, { immediate: true, flush: "post" });
</script>

<style scoped>
.map-center-pin { position: absolute; z-index: 5; inset: 0; pointer-events: none; }
/* Both modes paint the SAME native SVG in this overlay. The draggable native
   marker underneath remains a keyboard/pointer hit target, not a second image
   rasterized by MapLibre's will-change/rotateX transform. */
:global(.map-selection-pin__target) {
  position: absolute; z-index: 0; left: var(--map-pin-x, 50%); top: var(--map-pin-y, 50%); width: 32px; height: 32px;
  transform: translate(-50%, -50%); border: 2px solid #fff; border-radius: 50%;
  background: color-mix(in srgb, currentColor 16%, transparent);
  box-shadow: 0 0 0 1px currentColor, 0 2px 9px rgba(0, 0, 0, .4);
  pointer-events: none;
}
:global(.sos-sheet__map-wrap--direct-pin .sos-selection-marker > svg) { opacity: 0; }
.map-center-pin__symbol :deep(svg) { position: relative; z-index: 1; }
.map-center-pin__symbol { position: absolute; z-index: 1; width: 27px; height: 41px;
  left: var(--map-pin-x, 50%); top: var(--map-pin-y, 50%);
  transform: translate(-50%, calc(-100% + 6.5px)); }
:global(.sos-sheet__map-wrap:has(.sos-selection-marker:focus-visible) .map-center-pin .map-selection-pin__target) {
  outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 2px;
}
@media (forced-colors: active) {
  :global(.map-selection-pin__target) { border-color: Canvas; background: Canvas; box-shadow: 0 0 0 2px Highlight; }
}
</style>
