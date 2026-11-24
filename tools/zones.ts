import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

type Box = {
  extent_x: number;
  extent_y: number;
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
type Point = { name: string; x: number; y: number; r: number };
type Shape = { c: number[] } | { b: number[] } | { p: number[] };

const API = "https://squadcalc.app/api/get/layer?name=";
const VERSION = process.env.SQC_VERSION ?? "46.2.0";
const PAUSE = 1500;
const NEAR = 150;

const root = new URL("../", import.meta.url);
const maps = JSON.parse(
  readFileSync(new URL("src/data/layers.json", root), "utf8"),
) as Record<
  string,
  { points: Point[]; layers: { id: string; mode: string }[] }
>;
const out = new URL("src/data/zones/", root);
const cache = new URL("node_modules/.cache/zones/", root);
mkdirSync(out, { recursive: true });
mkdirSync(cache, { recursive: true });
const only = process.argv.slice(2);

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const m = (v: number) => Math.round(v) / 100;
const norm = (s: string) => s.toLowerCase().replace(/[^a-zа-я0-9]/g, "");

function turn(b: Box) {
  let a = b.rotation_z;
  if (Math.abs(b.rotation_y) > 89 && Math.abs(b.rotation_y) < 91)
    a += (b.rotation_y > 0 ? -1 : 1) * (b.rotation_x + b.rotation_y);
  return Math.round(a * 10) / 10;
}

function shape(o: Obj, c0: Corner): Shape | null {
  const x = m(o.location_x - c0.location_x);
  const y = m(o.location_y - c0.location_y);
  if (o.isSphere) return { c: [x, y, m(Number(o.sphereRadius))] };
  const b = o.boxExtent;
  if (o.isBox)
    return {
      b: [
        x,
        y,
        m(b.extent_x * (b.scaling_x ?? 1)),
        m(b.extent_y * (b.scaling_y ?? 1)),
        turn(b),
      ],
    };
  if (o.isCapsule) {
    const r = Number(o.capsuleRadius);
    const len = Number(o.capsuleLength);
    return { p: [x, y, m(r), m(len - r), len !== r ? turn(b) : 0] };
  }
  return null;
}

async function layer(id: string) {
  const file = new URL(`${id}.json`, cache);
  if (!existsSync(file)) {
    if (requests++) await wait(PAUSE);
    const res = await fetch(API + encodeURIComponent(id), {
      headers: {
        "x-app-version": VERSION,
        "user-agent": "squad-planner zones tool",
      },
    });
    if (!res.ok) return null;
    writeFileSync(file, await res.text());
  }
  return JSON.parse(readFileSync(file, "utf8")) as {
    mapTextureCorners: Corner[];
    objectives: Record<string, Objective | { points: Objective[] }>;
  };
}

let requests = 0;
for (const [map, data] of Object.entries(maps)) {
  if (only.length && !only.includes(map)) continue;
  const found: Record<number, Shape[]> = {};
  const order = [...data.layers].sort(
    (a, b) => Number(b.mode === "RAAS") - Number(a.mode === "RAAS"),
  );
  for (const l of order) {
    if (Object.keys(found).length === data.points.length) break;
    const L = await layer(l.id);
    if (!L) {
      console.log(`  ${l.id}: no data`);
      continue;
    }
    const [a, b] = L.mapTextureCorners;
    const c0 = {
      location_x: Math.min(a.location_x, b.location_x),
      location_y: Math.min(a.location_y, b.location_y),
    };
    const all = Object.values(L.objectives).flatMap((v) =>
      "points" in v ? v.points : [v],
    );
    for (const o of all) {
      if (!o.objects?.length || (o.objectName ?? "").includes("Main")) continue;
      const x = m(o.location_x - c0.location_x);
      const y = m(o.location_y - c0.location_y);
      let best = -1;
      let dist = Infinity;
      data.points.forEach((p, i) => {
        const d = Math.hypot(p.x - x, p.y - y);
        const named = norm(p.name) === norm(o.name);
        if ((named ? d < NEAR : d < NEAR / 3) && d < dist) {
          best = i;
          dist = d;
        }
      });
      if (best < 0 || found[best]) continue;
      const shapes = o.objects
        .map((z) => shape(z, c0))
        .filter((s) => s !== null);
      if (shapes.length) found[best] = shapes;
    }
  }
  writeFileSync(new URL(`${map}.json`, out), JSON.stringify(found) + "\n");
  console.log(
    `${map}: ${Object.keys(found).length}/${data.points.length} points`,
  );
}
console.log(`requests: ${requests}`);
