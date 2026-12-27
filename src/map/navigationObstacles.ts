import { inside } from "./navigation.ts";
import type { Point } from "./coords.ts";

type Vertex = [number, number];
type Footprint = { polygon: Vertex[]; minX: number; maxX: number; minY: number; maxY: number };
export type Obstructions = (a: Point, b: Point) => boolean;

const binSize = 32;

function cross(a: Point, b: Point, c: Point) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function distanceSquared(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0;
  return (p.x - a.x - t * dx) ** 2 + (p.y - a.y - t * dy) ** 2;
}

function nearEdge(a: Point, b: Point, c: Point, d: Point, limit: number) {
  const abc = cross(a, b, c);
  const abd = cross(a, b, d);
  const cda = cross(c, d, a);
  const cdb = cross(c, d, b);
  return (
    (abc * abd < 0 && cda * cdb < 0) ||
    distanceSquared(a, c, d) <= limit ||
    distanceSquared(b, c, d) <= limit ||
    distanceSquared(c, a, b) <= limit ||
    distanceSquared(d, a, b) <= limit
  );
}

export function readObstructions(
  data: unknown,
  clearance: number,
  includeFences = true,
): Obstructions | undefined {
  if (!Array.isArray(data) || !data.length) return;
  const bins = new Map<number, Footprint[]>();
  const key = (x: number, y: number) => y * 65536 + x;
  for (const record of data) {
    if (!Array.isArray(record) || record.length !== 5) return;
    const [kind, ...points] = record;
    if (kind !== "solid" && kind !== "fence") return;
    if (
      !points.every(
        (p) =>
          Array.isArray(p) &&
          p.length === 2 &&
          p.every((v) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 100_000),
      )
    )
      return;
    const polygon = points as Vertex[];
    const xs = polygon.map(([x]) => x);
    const ys = polygon.map(([, y]) => y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    if (maxX - minX > 85 || maxY - minY > 85) return;
    if (kind === "fence" && !includeFences) continue;
    const footprint = { polygon, minX, maxX, minY, maxY };
    for (let y = Math.floor(minY / binSize); y <= Math.floor(maxY / binSize); y++)
      for (let x = Math.floor(minX / binSize); x <= Math.floor(maxX / binSize); x++) {
        const index = key(x, y);
        const bin = bins.get(index);
        if (bin) bin.push(footprint);
        else bins.set(index, [footprint]);
      }
  }
  const limit = clearance ** 2;
  return (a, b) => {
    const left = Math.min(a.x, b.x) - clearance;
    const right = Math.max(a.x, b.x) + clearance;
    const top = Math.min(a.y, b.y) - clearance;
    const bottom = Math.max(a.y, b.y) + clearance;
    for (let y = Math.floor(top / binSize); y <= Math.floor(bottom / binSize); y++)
      for (let x = Math.floor(left / binSize); x <= Math.floor(right / binSize); x++) {
        const bin = bins.get(key(x, y));
        if (!bin) continue;
        for (const { polygon, minX, maxX, minY, maxY } of bin) {
          if (left > maxX || right < minX || top > maxY || bottom < minY) continue;
          if (inside(a, polygon) || inside(b, polygon)) return true;
          for (let i = 0; i < polygon.length; i++) {
            const [cx, cy] = polygon[i];
            const [dx, dy] = polygon[(i + 1) % polygon.length];
            if (nearEdge(a, b, { x: cx, y: cy }, { x: dx, y: dy }, limit)) return true;
          }
        }
      }
    return false;
  };
}
