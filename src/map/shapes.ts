import polygonClipping, { type MultiPolygon, type Ring } from "polygon-clipping";

export type Shape = { c: number[] } | { b: number[] } | { p: number[] };
export type Zones = Record<string, Shape[]>;
type At = [number, number];

const SEG = 128;

const circle = (x: number, y: number, r: number): Ring =>
  Array.from({ length: SEG }, (_, i) => {
    const a = (i / SEG) * 2 * Math.PI;
    return [x + r * Math.cos(a), y + r * Math.sin(a)];
  });

function turn(x: number, y: number, dx: number, dy: number, deg: number): [number, number] {
  const t = (deg * Math.PI) / 180;
  return [x + dx * Math.cos(t) - dy * Math.sin(t), y + dx * Math.sin(t) + dy * Math.cos(t)];
}

const rect = (x: number, y: number, w: number, h: number, a: number): Ring =>
  [
    [-w, -h],
    [w, -h],
    [w, h],
    [-w, h],
  ].map(([dx, dy]) => turn(x, y, dx, dy, a));

function rings(s: Shape): Ring[] {
  if ("c" in s) return [circle(s.c[0], s.c[1], s.c[2])];
  if ("b" in s) return [rect(s.b[0], s.b[1], s.b[2], s.b[3], s.b[4])];
  const [x, y, r, half, a] = s.p;
  const ends = [-half, half].map((dy) => turn(x, y, 0, dy, a));
  return [
    ...(half > 0 ? [rect(x, y, r, half, a)] : []),
    ...ends.map(([cx, cy]) => circle(cx, cy, r)),
  ];
}

function merge(shapes: Shape[]): MultiPolygon {
  const rs = shapes.flatMap(rings);
  if (rs.length < 2) return rs.map((r) => [r]);
  try {
    const [first, ...rest] = rs.map((r): [Ring] => [r]);
    return polygonClipping.union(first, ...rest);
  } catch {
    return rs.map((r) => [r]);
  }
}

const flip = (polys: MultiPolygon): At[][][] =>
  polys.map((poly) => poly.map((ring) => ring.map(([x, y]) => [-y, x] as At)));

export const outline = (shapes: Shape[]) => flip(merge(shapes));

function trim(shapes: Shape[], edge: At[]): MultiPolygon {
  const all = merge(shapes);
  try {
    return polygonClipping.intersection(all, [edge]);
  } catch {
    return all;
  }
}

export const within = (shapes: Shape[], edge: At[]) => flip(trim(shapes, edge));

export function around(lock: Shape[], safe: Shape[], edge: At[]) {
  const all = trim(lock, edge);
  try {
    return flip(polygonClipping.difference(all, merge(safe)));
  } catch {
    return flip(all);
  }
}

const near = ([x, y]: At, [ax, ay]: At, [bx, by]: At) => {
  const dx = bx - ax;
  const dy = by - ay;
  const t = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1);
  const k = Math.min(Math.max(t, 0), 1);
  return Math.hypot(x - ax - k * dx, y - ay - k * dy);
};

export function rim(polys: At[][][], edge: At[]): At[][] {
  const out: At[][] = [];
  for (const ring of polys.flat()) {
    const n = ring.length;
    const cut = ring.map((a, i) => {
      const b = ring[(i + 1) % n];
      const at: At = [(a[1] + b[1]) / 2, -(a[0] + b[0]) / 2];
      return edge.some((p, k) => near(at, p, edge[(k + 1) % edge.length]) < 0.5);
    });
    const from = cut.indexOf(true) + 1;
    let run: At[] = [];
    for (let k = 0; k < n; k++) {
      const i = (from + k) % n;
      if (cut[i]) {
        if (run.length > 1) out.push(run);
        run = [];
      } else {
        if (!run.length) run.push(ring[i]);
        run.push(ring[(i + 1) % n]);
      }
    }
    if (run.length > 1) out.push(run);
  }
  return out;
}

function inside([x, y]: [number, number], ring: Ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c;
  }
  return c;
}

const mid = (ring: Ring): At => {
  const { area, x, y } = weigh([ring as At[]]);
  return [x / area, y / area];
};

const gap = (base: [number, number], ring: Ring) =>
  inside(base, ring) ? 0 : Math.min(...ring.map(([x, y]) => Math.hypot(x - base[0], y - base[1])));

export const apart = (shapes: Shape[], base: At, edge: At[]): At[] =>
  trim(shapes, edge)
    .map(([ring]) => ({ at: mid(ring), d: gap(base, ring) }))
    .filter(({ at }) => at.every(Number.isFinite))
    .sort((a, b) => a.d - b.d)
    .slice(1)
    .map(({ at }) => at);

function weigh(poly: At[][]) {
  let area = 0;
  let x = 0;
  let y = 0;
  poly.forEach((ring, k) => {
    let a = 0;
    let rx = 0;
    let ry = 0;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      const c = p[0] * q[1] - q[0] * p[1];
      a += c / 2;
      rx += ((p[0] + q[0]) * c) / 6;
      ry += ((p[1] + q[1]) * c) / 6;
    });
    const s = Math.sign(a) * (k ? -1 : 1);
    area += a * s;
    x += rx * s;
    y += ry * s;
  });
  return { area, x, y };
}

export function center(polys: At[][][], flag: At): At {
  const parts = polys.map((poly) => ({ poly, ...weigh(poly) })).sort((a, b) => b.area - a.area);
  const sum = (k: "area" | "x" | "y") => parts.reduce((s, p) => s + p[k], 0);
  if (!(sum("area") > 0)) return flag;
  const big = parts[0];
  const spots: At[] = [
    [sum("x") / sum("area"), sum("y") / sum("area")],
    [big.x / big.area, big.y / big.area],
  ];
  const hit = (at: At) =>
    polys.some(([edge, ...holes]) => inside(at, edge) && !holes.some((h) => inside(at, h)));
  return spots.find(hit) ?? flag;
}
