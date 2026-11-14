import {
  type LatLng,
  type LatLngBoundsExpression,
  type LatLngExpression,
} from "leaflet";

export type Point = { x: number; y: number };

export const toLatLng = (x: number, y: number): LatLngExpression => [-y, x];
export const fromLatLng = (p: LatLng): Point => ({ x: p.lng, y: -p.lat });
export const mapBounds = (w: number, h: number): LatLngBoundsExpression => [
  [-h, 0],
  [0, w],
];
