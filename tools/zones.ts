import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { origin } from "./origin.ts";
import { load } from "./source.ts";

type Box = {
  extent_x: number;
  extent_y: number;
  extent_z: number;
  rotation_x: number;
  rotation_y: number;
  rotation_z: number;
  scaling_x?: number;
  scaling_y?: number;
};
type Obj = {
  location_x: number;
  location_y: number;
  isSphere: boolean;
  isBox: boolean;
  isCapsule: boolean;
  sphereRadius: string;
  boxExtent: Box;
  capsuleRadius?: string;
  capsuleLength?: string;
};
type Objective = {
  name: string;
  objectName: string;
  location_x: number;
  location_y: number;
  objects: Obj[];
};
type Corner = { location_x: number; location_y: number };
type Protection = { teamid: string; deployableLockDistance?: number; objects: Obj[] };
type BorderPt = Corner & {
  arriveTangent_x: number;
  arriveTangent_y: number;
  leaveTangent_x: number;
  leaveTangent_y: number;
  type?: string;
};
type Point = { name: string; x: number; y: number; r: number };
type Shape = { c: number[] } | { b: number[] } | { p: number[] };

const NEAR = 150;

const root = new URL("../", import.meta.url);
const maps = JSON.parse(readFileSync(new URL("src/data/layers.json", root), "utf8")) as Record<
  string,
  {
    points: Point[];
    layers: {
      id: string;
      mode: string;
      mains: [number, number][];
      lanes: { clusters: number[][] }[];
    }[];
  }
>;
const out = new URL("src/data/zones/", root);
const bordersFile = new URL("src/data/borders.json", root);
mkdirSync(out, { recursive: true });
const only = process.argv.slice(2);
const borders: Record<string, [number, number][]> = existsSync(bordersFile)
  ? JSON.parse(readFileSync(bordersFile, "utf8"))
  : {};

const m = (v: number) => Math.round(v) / 100;
const norm = (s: string) => s.toLowerCase().replace(/[^a-zа-я0-9]/g, "");

function turn(b: Box) {
  let a = b.rotation_z;
  if (Math.abs(b.rotation_y) > 89 && Math.abs(b.rotation_y) < 91)
    a += (b.rotation_y > 0 ? -1 : 1) * (b.rotation_x + b.rotation_y);
  return Math.round(a * 10) / 10;
}

function lying(b: Box) {
  const [r, p, y] = [b.rotation_x, b.rotation_y, b.rotation_z].map((a) => (a * Math.PI) / 180);
  const ux = -(Math.cos(r) * Math.sin(p) * Math.cos(y) + Math.sin(r) * Math.sin(y));
  const uy = Math.cos(y) * Math.sin(r) - Math.cos(r) * Math.sin(p) * Math.sin(y);
  const a = (Math.atan2(uy, ux) * 180) / Math.PI - 90;
  return Math.round((((a % 180) + 180) % 180) * 10) / 10;
}

function shape(o: Obj, c0: Corner): Shape | null {
  const x = m(o.location_x - c0.location_x);
  const y = m(o.location_y - c0.location_y);
  if (o.isSphere) return { c: [x, y, m(Number(o.sphereRadius))] };
  const b = o.boxExtent;
  if (o.isBox)
    return {
      b: [x, y, m(b.extent_x * (b.scaling_x ?? 1)), m(b.extent_y * (b.scaling_y ?? 1)), turn(b)],
    };
  if (o.isCapsule) {
    const r = Number(o.capsuleRadius ?? o.sphereRadius);
    if (o.capsuleLength === undefined) {
      const lying = Math.abs(b.rotation_y) > 45 && Math.abs(b.rotation_y) < 135;
      const half = lying ? b.extent_z - r : 0;
      return { p: [x, y, m(r), m(half), half ? Math.round((b.rotation_z + 90) * 10) / 10 : 0] };
    }
    const len = Number(o.capsuleLength);
    return { p: [x, y, m(r), m(len - r), len !== r ? lying(b) : 0] };
  }
  return null;
}
function spline(pts: BorderPt[], c0: Corner): [number, number][] {
  const out: [number, number][] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const ax = m(a.location_x - c0.location_x);
    const ay = m(a.location_y - c0.location_y);
    out.push([ax, ay]);
    if (a.type === "Linear") continue;
    const bx = m(b.location_x - c0.location_x);
    const by = m(b.location_y - c0.location_y);
    const t0x = m(a.leaveTangent_x);
    const t0y = m(a.leaveTangent_y);
    const t1x = m(b.arriveTangent_x);
    const t1y = m(b.arriveTangent_y);
    for (let s = 1; s < 8; s++) {
      const t = s / 8;
      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      out.push([
        Math.round((h00 * ax + h10 * t0x + h01 * bx + h11 * t1x) * 100) / 100,
        Math.round((h00 * ay + h10 * t0y + h01 * by + h11 * t1y) * 100) / 100,
      ]);
    }
  }
  return out;
}
function grow(s: Shape, d: number): Shape {
  if ("c" in s) return { c: [s.c[0], s.c[1], s.c[2] + d] };
  if ("b" in s) return { b: [s.b[0], s.b[1], s.b[2] + d, s.b[3] + d, s.b[4]] };
  return { p: [s.p[0], s.p[1], s.p[2] + d, s.p[3], s.p[4]] };
}

const layer = (id: string) =>
  load<{
    mapTextureCorners: Corner[];
    border?: BorderPt[];
    objectives: Record<string, Objective | { points: Objective[] }>;
    capturePoints?: { points?: { objectives?: Objective[] } };
    mapAssets?: { protectionZones?: Protection[] };
  }>(id);

const SLACK = 0.05;
const values = (s: Shape) => Object.values(s)[0] as number[];
const alike = (a: Shape, b: Shape) => {
  if (Object.keys(a)[0] !== Object.keys(b)[0]) return false;
  const [x, y] = [values(a), values(b)];
  const spin = Math.abs((x[4] ?? 0) - (y[4] ?? 0)) % 180;
  return (
    x.slice(0, 4).every((v, i) => Math.abs(v - y[i]) <= SLACK) && Math.min(spin, 180 - spin) <= 0.2
  );
};
const unchanged = (a: Shape[], b: Shape[]) =>
  a.length === b.length && a.every((x) => b.some((y) => alike(x, y)));

const far = (a: [number, number][], b: [number, number][]) =>
  Math.max(...a.map(([x, y]) => Math.min(...b.map(([u, v]) => Math.hypot(x - u, y - v)))));

for (const [map, data] of Object.entries(maps)) {
  if (only.length && !only.includes(map)) continue;
  const found: Record<string, Shape[]> = {};
  let border: [number, number][] | null = null;
  const own: [string, [number, number][]][] = [];
  const order = [...data.layers].sort(
    (a, b) => Number(b.mode === "RAAS") - Number(a.mode === "RAAS"),
  );
  for (const l of order) {
    const L = await layer(l.id);
    if (!L) {
      if (l.id === "Anvil_TC_v1") {
        const previous = JSON.parse(readFileSync(new URL("anvil.json", out), "utf8")) as Record<
          string,
          Shape[]
        >;
        for (const [key, shapes] of Object.entries(previous))
          if (key.endsWith(":" + l.id)) found[key] = shapes;
      }
      console.log(`  ${l.id}: no data`);
      continue;
    }
    const c0 = origin(l.id, L.mapTextureCorners);
    if ((L.border?.length ?? 0) >= 3) {
      const line = spline(L.border!, c0);
      border ??= line;
      own.push([l.id, line]);
    }
    const all = Object.entries(L.objectives)
      .filter(([key]) => !key.endsWith("Main"))
      .flatMap(([, v]) => ("points" in v ? v.points : [v]));
    const used = new Set(l.lanes.flatMap((lane) => lane.clusters.flat()));
    const done = new Set<Objective>();
    const settle = (o: Objective, byName: boolean) => {
      if (!o.objects?.length) return;
      const x = m(o.location_x - c0.location_x);
      const y = m(o.location_y - c0.location_y);
      const pick = (mine: boolean) => {
        let best = -1;
        let dist = Infinity;
        data.points.forEach((p, i) => {
          if (mine && !used.has(i)) return;
          const d = Math.hypot(p.x - x, p.y - y);
          const named = norm(p.name) === norm(o.name);
          if ((named ? d < NEAR : !byName && d < NEAR / 3) && d < dist) {
            best = i;
            dist = d;
          }
        });
        return best;
      };
      const own = pick(true);
      const best = own < 0 ? pick(false) : own;
      if (best < 0 || found[`${l.id}:${best}`]) return;
      const shapes = o.objects.map((z) => shape(z, c0)).filter((s) => s !== null);
      if (!shapes.length) return;
      done.add(o);
      found[`${l.id}:${best}`] = shapes;
      found[best] ??= shapes;
    };
    for (const o of all) settle(o, true);
    for (const o of all) if (!done.has(o)) settle(o, false);
  }
  for (const l of data.layers) {
    const L = await layer(l.id);
    if (!L || l.mains.length < 2) continue;
    const c0 = origin(l.id, L.mapTextureCorners);
    const base = (team: string) => {
      const o = (L.objectives[team === "1" ? "00-Team1 Main" : "Z-Team2 Main"] ??
        L.capturePoints?.points?.objectives?.find((p) =>
          p.objectName?.includes(`Team${team}Main`),
        )) as Objective | undefined;
      if (!o) return undefined;
      const x = m(o.location_x - c0.location_x);
      const y = m(o.location_y - c0.location_y);
      return l.mains
        .map(([mx, my], i) => [Math.hypot(mx - x, my - y), i])
        .sort((p, q) => p[0] - q[0])[0][1];
    };
    for (const z of L.mapAssets?.protectionZones ?? []) {
      if (z.teamid === "0" || Math.abs(z.objects[0]?.boxExtent?.extent_x ?? 0) < 100) continue;
      const lock = m(Number(z.deployableLockDistance ?? 0));
      for (const o of z.objects) {
        const sh = shape(o, c0);
        if (!sh) continue;
        const x = m(o.location_x - c0.location_x);
        const y = m(o.location_y - c0.location_y);
        const k =
          base(z.teamid) ??
          l.mains
            .map(([mx, my], i) => [Math.hypot(mx - x, my - y), i])
            .sort((p, q) => p[0] - q[0])[0][1];
        (found[`m${k}:${l.id}`] ??= []).push(sh);
        if (lock) (found[`n${k}:${l.id}`] ??= []).push(grow(sh, lock));
      }
    }
  }
  const file = new URL(`${map}.json`, out);
  const before = existsSync(file)
    ? (JSON.parse(readFileSync(file, "utf8")) as Record<string, Shape[]>)
    : {};
  for (const [key, shapes] of Object.entries(found))
    if (before[key] && unchanged(before[key], shapes)) found[key] = before[key];
  if (border) {
    const old = borders[map];
    if (old && Math.max(far(old, border), far(border, old)) < 1) border = old;
    borders[map] = border;
    for (const [id, line] of own) {
      if (Math.max(far(line, border), far(border, line)) > 20) borders[id] = line;
      else delete borders[id];
    }
  }
  const keys = [...new Set([...Object.keys(before), ...Object.keys(found)])].filter(
    (k) => found[k],
  );
  const next = Object.fromEntries(keys.map((k) => [k, found[k]]));
  if (JSON.stringify(next) !== JSON.stringify(before))
    writeFileSync(file, JSON.stringify(next) + "\n");
  console.log(
    `${map}: ${Object.keys(found).filter((k) => /^\d+$/.test(k)).length}/${data.points.length} points, by layer ${Object.keys(found).filter((k) => /^[A-Za-z].*:\d+$/.test(k)).length}, mains ${Object.keys(found).filter((k) => k.startsWith("m")).length}${border ? `, border ${border.length}` : ""}`,
  );
}
writeFileSync(bordersFile, JSON.stringify(borders) + "\n");
