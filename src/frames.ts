import type { Marker, Polygon } from "leaflet";
import { toLatLng, type Point } from "./map/coords";

export type Frame = {
  rect: Polygon;
  label: Marker | null;
  ids: string[];
  c: Point[];
  top: Point;
};

const KEEP_AXIS = 0.95;

export function fit(pts: Point[], pad: number) {
  const dirs = [0];
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++)
      dirs.push(Math.atan2(pts[j].y - pts[i].y, pts[j].x - pts[i].x));
  let best: { a: number; u0: number; u1: number; v0: number; v1: number; s: number } | null = null;
  for (const a of dirs) {
    const [cs, sn] = [Math.cos(a), Math.sin(a)];
    const us = pts.map((p) => p.x * cs + p.y * sn);
    const vs = pts.map((p) => p.y * cs - p.x * sn);
    const r = { a, u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs) };
    const s = (r.u1 - r.u0 + 2 * pad) * (r.v1 - r.v0 + 2 * pad);
    if (!best || s < best.s * KEEP_AXIS) best = { ...r, s };
  }
  const { a, u0, u1, v0, v1 } = best!;
  const [cs, sn] = [Math.cos(a), Math.sin(a)];
  const back = (u: number, v: number) => ({ x: u * cs - v * sn, y: u * sn + v * cs });
  const c = [
    back(u0 - pad, v0 - pad),
    back(u1 + pad, v0 - pad),
    back(u1 + pad, v1 + pad),
    back(u0 - pad, v1 + pad),
  ];
  const top = c.reduce((m, p) => (p.y < m.y - 0.5 || (Math.abs(p.y - m.y) <= 0.5 && p.x < m.x) ? p : m));
  return { c, top };
}

export const frameLls = (c: Point[], dx = 0, dy = 0) => c.map((p) => toLatLng(p.x + dx, p.y + dy));

export function shiftFrames(
  frames: Map<string, Frame>,
  ids: Set<string>,
  dx: number,
  dy: number,
) {
  for (const f of frames.values()) {
    if (!f.ids.length || !f.ids.every((id) => ids.has(id))) continue;
    f.rect.setLatLngs(frameLls(f.c, dx, dy));
    f.label?.setLatLng(toLatLng(f.top.x + dx, f.top.y + dy));
  }
}
