import type { Marker, Polygon } from "leaflet";
import { toLatLng, type Point } from "./map/coords";

export type Frame = {
  rect: Polygon;
  label: Marker | null;
  ids: string[];
  c: Point[];
  top: Point;
};

const ARC = 6;

function hull(pts: Point[]) {
  const ps = [...new Map(pts.map((p) => [`${p.x},${p.y}`, p])).values()].sort(
    (a, b) => a.x - b.x || a.y - b.y,
  );
  if (ps.length < 3) return ps;
  const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: Point[]) => {
    const h: Point[] = [];
    for (const p of list) {
      while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop();
      h.push(p);
    }
    h.pop();
    return h;
  };
  return [...half(ps), ...half([...ps].reverse())];
}

export function fit(pts: Point[], pad: number) {
  const h = hull(pts);
  const c: Point[] = [];
  const n = h.length;
  for (let i = 0; i < n; i++) {
    const p = h[i];
    const prev = h[(i - 1 + n) % n];
    const next = h[(i + 1) % n];
    const a0 = n === 1 ? 0 : Math.atan2(p.y - prev.y, p.x - prev.x) - Math.PI / 2;
    let a1 = n === 1 ? 2 * Math.PI : Math.atan2(next.y - p.y, next.x - p.x) - Math.PI / 2;
    if (n === 2) a1 = a0 + Math.PI;
    while (a1 < a0) a1 += 2 * Math.PI;
    const steps = Math.max(1, Math.round(((a1 - a0) / Math.PI) * ARC));
    for (let k = 0; k <= steps; k++) {
      const a = a0 + ((a1 - a0) * k) / steps;
      c.push({ x: p.x + pad * Math.cos(a), y: p.y + pad * Math.sin(a) });
    }
  }
  const top = c.reduce((m, p) => (p.y < m.y ? p : m));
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
