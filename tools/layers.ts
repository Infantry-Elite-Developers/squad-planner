import { readFileSync, writeFileSync } from "node:fs";
import { format, resolveConfig } from "prettier";
import { origin } from "./origin.ts";
import { load } from "./source.ts";

type Obj = { isSphere: boolean; sphereRadius: string };
type Point = {
  name: string;
  location_x: number;
  location_y: number;
  pointPosition?: number;
  objects?: Obj[];
};
type Cluster = Point & { points?: Point[] };
type Spot = { location_x: number; location_y: number };
type Hex = Spot & { hexNum: number; initialTeam: string; boxExtent: { location_x: number } };
type Objective = { numberOfCaches: number; splinePoints: Spot[] };
type Layer = {
  gamemode: string;
  mapTextureCorners: { location_x: number; location_y: number }[];
  objectives: Record<string, Cluster>;
  capturePoints: {
    type: string;
    ways?: string[][];
    points?: { pointsOrder: string[]; objectives?: (Point & { objectName: string })[] };
    lanes?: {
      listOfLanes: string[];
      laneObjects: Record<string, { pointsOrder: string[]; weight?: number }>;
    };
    hexs?: { hexs: Hex[] };
    destructionObject?: { phases: { phaseObjectives: Objective[] }[] };
    objectiveSpawnLocations?: Spot[];
  };
};
type Entry = {
  id: string;
  mode: string;
  mains: [number, number][];
  lanes: { name: string; weight?: number; clusters: number[][] }[];
  hex?: { r: number; cells: [number, number, number, number][] };
  phases?: { caches: number; area: [number, number][]; spots: [number, number][] }[][];
};
type MapData = { points: { name: string; x: number; y: number; r: number }[]; layers: Entry[] };

const SAME = 5;
const plain = (s: string) => s.toLowerCase().replace(/[^a-zа-я0-9]/g, "");
const alike = (a: string, b: string) => plain(a) === plain(b);

const root = new URL("../", import.meta.url);
const file = new URL("src/data/layers.json", root);
const [map, ...ids] = process.argv.slice(2);
if (!map || !ids.length) {
  console.log("usage: npm run layers -- <map> <layer> [layer...]");
  process.exit(1);
}

const dm = (v: number) => Math.round(v / 10) / 10;

function loop(pts: [number, number][]): [number, number][] {
  const n = pts.length;
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((k) => pts[(i + k + n) % n]);
    for (let s = 0; s < 8; s++) {
      const t = s / 8;
      const t2 = t * t;
      const t3 = t2 * t;
      const at = (k: 0 | 1) =>
        Math.round(
          0.5 *
            (2 * p1[k] +
              (p2[k] - p0[k]) * t +
              (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
              (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3),
        );
      out.push([at(0), at(1)]);
    }
  }
  return out;
}

function inside([x, y]: [number, number], poly: [number, number][]) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i];
    const [bx, by] = poly[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c;
  }
  return c;
}
const maps = JSON.parse(readFileSync(file, "utf8")) as Record<string, MapData>;
const data: MapData = (maps[map] ??= { points: [], layers: [] });

for (const id of ids) {
  const L = await load<Layer>(id);
  if (!L) throw new Error(`${id}: no data`);
  const { location_x: x0, location_y: y0 } = origin(id, L.mapTextureCorners);
  const at = (o: Spot): [number, number] => [
    Math.round((o.location_x - x0) / 100),
    Math.round((o.location_y - y0) / 100),
  ];
  const used = new Set(
    data.layers.find((l) => l.id === id)?.lanes.flatMap((l) => l.clusters.flat()),
  );
  const point = (o: Point) => {
    const [x, y] = at(o);
    const near = data.points
      .map((p, i) => ({ i, d: Math.hypot(p.x - x, p.y - y), used: used.has(i) }))
      .filter((p) => p.d < SAME && alike(data.points[p.i].name, o.name))
      .sort((p, q) => Number(q.used) - Number(p.used) || p.d - q.d);
    if (near.length) return near[0].i;
    const r = Math.max(0, ...(o.objects ?? []).map((z) => Number(z.sphereRadius) / 100 || 0));
    data.points.push({ name: o.name, x, y, r: Math.round(r) || 50 });
    return data.points.length - 1;
  };
  const O = L.objectives;
  const main = (k: string) => /Main$/.test(k);
  const base = (team: 1 | 2) =>
    Object.entries(O).find(([k]) => k.endsWith(`Team${team} Main`))?.[1] ??
    L.capturePoints.points?.objectives?.find((o) => o.objectName.includes(`Team${team}`));
  const cluster = (k: string) => (O[k].points ?? [O[k]]).map(point);
  const c = L.capturePoints;
  let lanes: Entry["lanes"];
  if (c.type === "TC Hex Zone" || c.type === "Destruction") lanes = [];
  else if (c.ways)
    lanes = c.ways.map((way, i) => ({
      name: c.ways!.length > 1 ? String.fromCharCode(65 + i) : "Main",
      clusters: way.map(cluster),
    }));
  else if (c.type === "RAASLane Graph")
    lanes = c.lanes!.listOfLanes.map((name) => ({
      name,
      weight: c.lanes!.laneObjects[name].weight,
      clusters: c.lanes!.laneObjects[name].pointsOrder.filter((k) => !main(k)).map(cluster),
    }));
  else if (c.type === "AAS Graph") {
    const key = Object.fromEntries(
      Object.entries(O).map(([k, v]) => [
        (v as { objectDisplayName?: string }).objectDisplayName ?? k,
        k,
      ]),
    );
    lanes = [
      {
        name: "Main",
        clusters: c.points!.pointsOrder.filter((k) => !main(k)).map((k) => cluster(key[k] ?? k)),
      },
    ];
  } else {
    const groups: string[][] = [];
    let last = Infinity;
    for (const k of Object.keys(O).filter((k) => !main(k))) {
      const pos = O[k].pointPosition ?? 0;
      if (pos <= last) groups.push([]);
      groups[groups.length - 1].push(k);
      last = pos;
    }
    lanes = groups.map((g, i) => ({
      name: groups.length > 1 ? String.fromCharCode(65 + i) : "Main",
      clusters: g.map(cluster),
    }));
  }
  const entry: Entry = {
    id,
    mode: L.gamemode,
    mains: [at(base(1)!), at(base(2)!)],
    lanes,
  };
  if (c.type === "TC Hex Zone" && c.hexs) {
    const r = c.hexs.hexs[0].boxExtent.location_x / 100;
    entry.hex = {
      r,
      cells: c.hexs.hexs.map((h) => [
        dm(h.location_x - x0),
        dm(h.location_y - y0),
        Number(h.initialTeam),
        h.hexNum,
      ]),
    };
  }
  if (c.type === "Destruction" && c.destructionObject) {
    const spots = (c.objectiveSpawnLocations ?? []).map(at);
    entry.phases = c.destructionObject.phases.map((ph) =>
      ph.phaseObjectives.map((o) => {
        const area = loop(o.splinePoints.map(at));
        return { caches: o.numberOfCaches, area, spots: spots.filter((s) => inside(s, area)) };
      }),
    );
  }
  data.layers = [...data.layers.filter((l) => l.id !== id), entry].sort((p, q) =>
    p.id.localeCompare(q.id),
  );
  console.log(
    `${id}: ${lanes.length} lanes, ${lanes.flatMap((l) => l.clusters).length} clusters` +
      (entry.hex ? `, ${entry.hex.cells.length} hexes` : "") +
      (entry.phases
        ? `, ${entry.phases.length} phases, ${entry.phases.flat().reduce((n, o) => n + o.spots.length, 0)} spots`
        : ""),
  );
}

const style = await resolveConfig(file);
writeFileSync(file, await format(JSON.stringify(maps, null, 2), { ...style, parser: "json" }));
console.log(`${map}: ${data.points.length} points, ${data.layers.length} layers`);
