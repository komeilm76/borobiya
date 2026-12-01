<template>
  <!-- The graphic is an actual clone of MapLibre's draggable default marker.
       Its native 14px offset places the geographic tip at the camera center. -->
  <div class="map-center-pin" :style="{ color: MAP_SELECTION_PIN_COLOR }" aria-hidden="true">
    <span class="map-selection-pin__target" />
    <span ref="symbol" class="map-center-pin__symbol" />
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import type { Marker } from "maplibre-gl";
import { cloneSelectionPinSvg, MAP_SELECTION_PIN_COLOR } from "@/map/selection-pin";

const props = defineProps<{ markerClass: typeof Marker | null }>();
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
/* Identical target rings. MapLibre's default marker element is 27 × 41 and
   its native -14px offset puts its geographic coordinate 34.5px from the top.
   This overlay's cloned SVG is positioned at that same offset. */
:global(.map-selection-pin__target) {
  position: absolute; z-index: 0; left: 50%; top: 50%; width: 32px; height: 32px;
  transform: translate(-50%, -50%); border: 2px solid #fff; border-radius: 50%;
  background: color-mix(in srgb, currentColor 16%, transparent);
  box-shadow: 0 0 0 1px currentColor, 0 2px 9px rgba(0, 0, 0, .4);
  pointer-events: none;
}
:global(.sos-selection-marker .map-selection-pin__target) { top: 34.5px; }
:global(.sos-selection-marker > svg), .map-center-pin__symbol :deep(svg) { position: relative; z-index: 1; }
.map-center-pin__symbol { position: absolute; z-index: 1; width: 27px; height: 41px;
  left: 50%; top: 50%; transform: translate(-50%, calc(-100% + 6.5px)); }
@media (forced-colors: active) {
  :global(.map-selection-pin__target) { border-color: Canvas; background: Canvas; box-shadow: 0 0 0 2px Highlight; }
}
</style>
