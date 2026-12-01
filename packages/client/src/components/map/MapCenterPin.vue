<template>
  <!-- The tip, not the graphic's midpoint, is aligned with MapLibre's camera center.
       A decorative overlay must never intercept drags, taps or zoom gestures. -->
  <div class="map-center-pin" aria-hidden="true">
    <span class="map-center-pin__target" />
    <svg class="map-center-pin__symbol" viewBox="0 0 40 52" focusable="false">
      <path d="M20 2C10 2 3 9.5 3 19c0 13 17 30 17 30s17-17 17-30C37 9.5 30 2 20 2Z"
        fill="currentColor" stroke="#fff" stroke-width="3" />
      <circle cx="20" cy="19" r="6" fill="#fff" />
    </svg>
    <span class="map-center-pin__tip" />
  </div>
</template>

<style scoped>
.map-center-pin { position: absolute; z-index: 5; inset: 0; pointer-events: none; color: #075e60; }
/* A small halo makes the target legible on pale roads and dark tiles without
   inventing a GPS accuracy radius. Its geometric center is the actual camera center. */
.map-center-pin__target { position: absolute; left: 50%; top: 50%; width: 32px; height: 32px;
  transform: translate(-50%, -50%); border: 2px solid #fff; border-radius: 50%;
  background: rgba(7, 94, 96, .16); box-shadow: 0 0 0 1px #075e60, 0 2px 9px rgba(0,0,0,.4); }
.map-center-pin__symbol { position: absolute; width: 40px; height: 52px;
  left: 50%; top: 50%; transform: translate(-50%, calc(-100% + 3px));
  filter: drop-shadow(0 3px 3px rgba(0,0,0,.65)); }
.map-center-pin__tip { position: absolute; left: 50%; top: 50%; width: 7px; height: 7px;
  transform: translate(-50%, -50%); border: 1.5px solid #fff; border-radius: 50%;
  background: #075e60; box-shadow: 0 1px 4px #000; }
@media (forced-colors: active) {
  .map-center-pin__symbol { filter: none; }
  .map-center-pin__symbol path { fill: Highlight; stroke: Canvas; }
  .map-center-pin__symbol circle { fill: Canvas; }
  .map-center-pin__target { border-color: Canvas; background: Canvas; box-shadow: 0 0 0 2px Highlight; }
  .map-center-pin__tip { background: Highlight; border-color: Canvas; }
}
</style>
