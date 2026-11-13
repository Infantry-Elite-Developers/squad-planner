import { type LatLngBoundsExpression, type LatLngExpression } from "leaflet";

export const toLatLng = (x: number, y: number): LatLngExpression => [-y, x];
export const mapBounds = (w: number, h: number): LatLngBoundsExpression => [
  [-h, 0],
  [0, w],
];
