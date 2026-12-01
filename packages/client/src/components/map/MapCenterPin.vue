<template>
  <!-- The graphic is an actual clone of MapLibre's draggable default marker.
       Its native 14px offset places the geographic tip at the camera center. -->
  <div class="map-center-pin" :class="{ 'map-center-pin--moving': moving && !position }" :style="{
    color: MAP_SELECTION_PIN_COLOR,
    '--map-pin-x': position ? `${position.x}px` : '50%',
    '--map-pin-y': position ? `${position.y}px` : '50%'
  }" aria-hidden="true">
    <span class="map-selection-pin__target" />
    <span ref="symbol" class="map-center-pin__symbol" />
    <span v-if="!position" class="map-center-pin__dot" />
  </div>
</template>

<script setup lang="ts">
import { ref, toRefs, watch } from "vue";
import type { Marker } from "maplibre-gl";
import { cloneSelectionPinSvg, MAP_SELECTION_PIN_COLOR } from "@/map/selection-pin";

const props = defineProps<{ markerClass: typeof Marker | null; position?: { x: number; y: number } | null; moving?: boolean }>();
const { moving } = toRefs(props);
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
/* Keep the native pin above the center dot: when settled, its pointed tip is
   the visible selected point, not a dot painted over the marker. While lifted,
   the dot remains exposed at the exact camera-center coordinate. */
.map-center-pin__symbol { position: absolute; z-index: 2; width: 27px; height: 41px;
  left: var(--map-pin-x, 50%); top: var(--map-pin-y, 50%);
  /* MapLibre's native tip is 34.5px below its top. At rest it lands exactly
     on the target; while panning it hovers 20px above the stationary crosshair. */
  transform: translate(-50%, calc(-100% + 6.5px));
  transition: transform 160ms ease-out; }
.map-center-pin--moving .map-center-pin__symbol { transform: translate(-50%, calc(-100% + 6.5px - 20px)); }
.map-center-pin__dot { position: absolute; z-index: 1; left: var(--map-pin-x, 50%); top: var(--map-pin-y, 50%);
  width: 9px; height: 9px; transform: translate(-50%, -50%); border: 2px solid #fff;
  border-radius: 50%; background: currentColor; box-shadow: 0 0 0 1px currentColor;
  pointer-events: none; }
@media (prefers-reduced-motion: reduce) {
  .map-center-pin__symbol { transition: none; }
}
:global(.sos-sheet__map-wrap:has(.sos-selection-marker:focus-visible) .map-center-pin .map-selection-pin__target) {
  outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 2px;
}
@media (forced-colors: active) {
  :global(.map-selection-pin__target) { border-color: Canvas; background: Canvas; box-shadow: 0 0 0 2px Highlight; }
  .map-center-pin__dot { border-color: Canvas; background: Highlight; box-shadow: 0 0 0 1px Canvas; }
}
</style>
