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

/** Place the visual overlay over the native marker's real screen position.
 * MapLibre's 27 × 41 default marker uses a -14px offset: its tip lies 34.5px
 * below its element's top. Rect ratios undo any scaling of the SOS sheet. */
export function selectionPinPixel(
  marker: Pick<DOMRect, "left" | "top" | "width" | "height">,
  frame: Pick<DOMRect, "left" | "top" | "width" | "height">,
  wrap: Pick<HTMLElement, "offsetWidth" | "offsetHeight" | "clientLeft" | "clientTop">
): { x: number; y: number } | null {
  if (frame.width <= 0 || frame.height <= 0 || marker.width <= 0 || marker.height <= 0) return null;
  const x = (marker.left + marker.width / 2 - frame.left) * wrap.offsetWidth / frame.width - wrap.clientLeft;
  const y = (marker.top + marker.height * (34.5 / 41) - frame.top) * wrap.offsetHeight / frame.height - wrap.clientTop;
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}
