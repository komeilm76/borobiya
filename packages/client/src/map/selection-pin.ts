import type { Marker } from "maplibre-gl";

/** The same native marker supplies both map-selection modes; don't redraw it. */
export const MAP_SELECTION_PIN_COLOR = "#075e60";

/** Clone MapLibre's own default pin, including its shadow, outline and center.
 * Keep the original Marker implementation for direct dragging and keyboard movement. */
export function cloneSelectionPinSvg(MarkerClass: typeof Marker): SVGSVGElement | null {
  const native = new MarkerClass({ color: MAP_SELECTION_PIN_COLOR });
  const svg = native.getElement().querySelector("svg");
  return svg ? svg.cloneNode(true) as SVGSVGElement : null;
}
