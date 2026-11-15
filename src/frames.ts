import { latLngBounds, type Marker, type Rectangle } from "leaflet";
import { toLatLng } from "./map/coords";

export type Frame = {
  rect: Rectangle;
  label: Marker | null;
  ids: string[];
  x0: number;
  y0: number;
  x1: number;
  y1: number;
};

type Box = Pick<Frame, "x0" | "y0" | "x1" | "y1">;

export const frameBounds = (f: Box, dx = 0, dy = 0) =>
  latLngBounds(toLatLng(f.x0 + dx, f.y0 + dy), toLatLng(f.x1 + dx, f.y1 + dy));

export function shiftFrames(
  frames: Map<string, Frame>,
  ids: Set<string>,
  dx: number,
  dy: number,
) {
  for (const f of frames.values()) {
    if (!f.ids.length || !f.ids.every((id) => ids.has(id))) continue;
    f.rect.setBounds(frameBounds(f, dx, dy));
    f.label?.setLatLng(toLatLng(f.x0 + dx, f.y0 + dy));
  }
}
