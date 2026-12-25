import type { Point } from "./map/coords.ts";

const STEPS = 12;
const HEAD = 38;
const TAIL = 14;
const NECK = 8;
const FLARE = 18;

export function curve(pts: Point[]): Point[] {
  if (pts.length < 2) return pts;
  const out: Point[] = [pts[0]];
  for (let i = 0; i < pts.length - 1; ++i) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    for (let k = 1; k <= STEPS; ++k) {
      const t = k / STEPS;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 *
        (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  return out;
}

export const bends = (pts: Point[]): Point[] =>
  pts.length < 2 ? [] : pts.slice(1).map((_, i) => curve(pts)[i * STEPS + STEPS / 2]);

export function strike(pts: Point[], scale: number): Point[] {
  const c = curve(pts);
  const acc = [0];
  for (let i = 1; i < c.length; ++i)
    acc.push(acc[i - 1] + Math.hypot(c[i].x - c[i - 1].x, c[i].y - c[i - 1].y));
  const len = acc[acc.length - 1];
  if (len < 1) return [];
  const k = Math.min(1 / scale, len / (HEAD * 2.2));
  const shaft = len - HEAD * k;
  const n = acc.findIndex((a) => a >= shaft);
  const f = (shaft - acc[n - 1]) / (acc[n] - acc[n - 1]);
  const base = {
    x: c[n - 1].x + (c[n].x - c[n - 1].x) * f,
    y: c[n - 1].y + (c[n].y - c[n - 1].y) * f,
  };
  const line = [...c.slice(0, n), base];
  const dir = (a: Point, b: Point) => {
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
  };
  const left: Point[] = [];
  const right: Point[] = [];
  line.forEach((p, i) => {
    const w = (TAIL + (NECK - TAIL) * (Math.min(acc[i], shaft) / shaft)) * k;
    const t = dir(line[Math.max(i - 1, 0)], line[i + 1] ?? c[n]);
    left.push({ x: p.x - t.y * w, y: p.y + t.x * w });
    right.push({ x: p.x + t.y * w, y: p.y - t.x * w });
  });
  const tip = c[c.length - 1];
  const u = dir(base, tip);
  const flare = FLARE * k;
  return [
    ...left,
    { x: base.x - u.y * flare, y: base.y + u.x * flare },
    tip,
    { x: base.x + u.y * flare, y: base.y - u.x * flare },
    ...right.reverse(),
  ];
}
