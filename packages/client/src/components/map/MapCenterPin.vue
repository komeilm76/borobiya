<template>
  <!-- Match the MapLibre default draggable marker's 27 × 41 silhouette and
       white center. Its 34.5px offset aligns the tip with the camera center. -->
  <div class="map-center-pin" :style="{ color: MAP_SELECTION_PIN_COLOR }" aria-hidden="true">
    <span class="map-selection-pin__target" />
    <svg class="map-center-pin__symbol" viewBox="0 0 27 41" focusable="false">
      <ellipse cx="13.5" cy="34.8" rx="10.5" ry="5.25" fill="#000" opacity=".16" />
      <path d="M27,13.5 C27,19.074644 20.250001,27.000002 14.75,34.500002 C14.016665,35.500004 12.983335,35.500004 12.25,34.500002 C6.7499993,27.000002 0,19.222562 0,13.5 C0,6.0441559 6.0441559,0 13.5,0 C20.955844,0 27,6.0441559 27,13.5 Z"
        fill="currentColor" stroke="rgba(0,0,0,.25)" stroke-width=".7" />
      <circle cx="13.5" cy="13.5" r="5.5" fill="#fff" />
    </svg>
  </div>
</template>

<script setup lang="ts">
import { MAP_SELECTION_PIN_COLOR } from "@/map/selection-pin";
</script>

<style scoped>
.map-center-pin { position: absolute; z-index: 5; inset: 0; pointer-events: none; }
/* The direct marker uses MapLibre's native default SVG and keyboard dragging;
   its decorative ring shares this geometry without replacing that behavior. */
:global(.map-selection-pin__target) {
  position: absolute; z-index: 0; left: 50%; top: 50%; width: 32px; height: 32px;
  transform: translate(-50%, -50%); border: 2px solid #fff; border-radius: 50%;
  background: color-mix(in srgb, currentColor 16%, transparent);
  box-shadow: 0 0 0 1px currentColor, 0 2px 9px rgba(0, 0, 0, .4);
  pointer-events: none;
}
:global(.sos-selection-marker .map-selection-pin__target) { top: 34.5px; }
:global(.sos-selection-marker > svg) { position: relative; z-index: 1; }
.map-center-pin__symbol { position: absolute; z-index: 1; width: 27px; height: 41px;
  left: 50%; top: 50%; transform: translate(-50%, calc(-100% + 6.5px));
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, .45)); }
@media (forced-colors: active) {
  .map-center-pin__symbol { filter: none; }
  .map-center-pin__symbol path { fill: Highlight; stroke: Canvas; }
  .map-center-pin__symbol circle { fill: Canvas; }
  :global(.map-selection-pin__target) { border-color: Canvas; background: Canvas; box-shadow: 0 0 0 2px Highlight; }
}
</style>
