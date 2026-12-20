import polygonClipping, { type MultiPolygon, type Ring } from "polygon-clipping";
import type { LatLngExpression } from "leaflet";

export type Shape = { c: number[] } | { b: number[] } | { p: number[] };
export type Zones = Record<string, Shape[]>;

const files = import.meta.glob<{ default: Zones }>("../data/zones/*.json");

export async function loadZones(map: string): Promise<Zones> {
  const f = files[`../data/zones/${map}.json`];
  return f ? (await f()).default : {};
}

const SEG = 64;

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

export function outline(shapes: Shape[]): LatLngExpression[][][] {
  return merge(shapes).map((poly) =>
    poly.map((ring) => ring.map(([x, y]) => [-y, x] as [number, number])),
  );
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

const mid = (ring: Ring): [number, number] => [
  ring.reduce((s, p) => s + p[0], 0) / ring.length,
  ring.reduce((s, p) => s + p[1], 0) / ring.length,
];

const gap = (base: [number, number], ring: Ring) =>
  inside(base, ring) ? 0 : Math.min(...ring.map(([x, y]) => Math.hypot(x - base[0], y - base[1])));

export const apart = (shapes: Shape[], base: [number, number]): [number, number][] =>
  merge(shapes)
    .map(([ring]) => ({ at: mid(ring), d: gap(base, ring) }))
    .filter(({ at }) => at.every(Number.isFinite))
    .sort((a, b) => a.d - b.d)
    .slice(1)
    .map(({ at }) => at);
