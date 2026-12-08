import type { Point } from "./map/coords";

const STEPS = 12;
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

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

export function strike(pts: Point[]): Point[] {
  const c = curve(pts);
  const acc = [0];
  for (let i = 1; i < c.length; ++i)
    acc.push(acc[i - 1] + Math.hypot(c[i].x - c[i - 1].x, c[i].y - c[i - 1].y));
  const len = acc[acc.length - 1];
  if (len < 1) return [];
  const head = clamp(len * 0.2, 25, 200);
  const w0 = clamp(len * 0.06, 12, 90);
  const neck = w0 * 0.55;
  const flare = neck * 2.3;
  const tan = (i: number) => {
    const a = c[Math.max(i - 1, 0)];
    const b = c[Math.min(i + 1, c.length - 1)];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
  };
  const left: Point[] = [];
  const right: Point[] = [];
  let n = 0;
  while (n < c.length - 1 && acc[n + 1] <= len - head) n++;
  for (let i = 0; i <= n; ++i) {
    const w = w0 + (neck - w0) * (acc[i] / (len - head || 1));
    const t = tan(i);
    left.push({ x: c[i].x - t.y * w, y: c[i].y + t.x * w });
    right.push({ x: c[i].x + t.y * w, y: c[i].y - t.x * w });
  }
  const tip = c[c.length - 1];
  const base = c[n];
  const dx = tip.x - base.x;
  const dy = tip.y - base.y;
  const l = Math.hypot(dx, dy) || 1;
  const u = { x: dx / l, y: dy / l };
  return [
    ...left,
    { x: base.x - u.y * flare, y: base.y + u.x * flare },
    tip,
    { x: base.x + u.y * flare, y: base.y - u.x * flare },
    ...right.reverse(),
  ];
}
