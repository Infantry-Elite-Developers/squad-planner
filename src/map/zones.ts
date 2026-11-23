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

export function outline(shapes: Shape[]): LatLngExpression[][][] {
  const rs = shapes.flatMap(rings);
  let geo: MultiPolygon = rs.map((r) => [r]);
  if (rs.length > 1) {
    try {
      const [first, ...rest] = rs.map((r): [Ring] => [r]);
      geo = polygonClipping.union(first, ...rest);
    } catch {
      geo = rs.map((r) => [r]);
    }
  }
  return geo.map((poly) => poly.map((ring) => ring.map(([x, y]) => [-y, x] as [number, number])));
}
