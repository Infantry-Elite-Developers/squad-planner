import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { format, resolveConfig } from "prettier";

type Obj = { isSphere: boolean; sphereRadius: string };
type Point = {
  name: string;
  location_x: number;
  location_y: number;
  pointPosition?: number;
  objects?: Obj[];
};
type Cluster = Point & { points?: Point[] };
type Layer = {
  gamemode: string;
  mapTextureCorners: { location_x: number; location_y: number }[];
  objectives: Record<string, Cluster>;
  capturePoints: {
    type: string;
    points?: { pointsOrder: string[] };
    lanes?: { listOfLanes: string[]; laneObjects: Record<string, { pointsOrder: string[] }> };
  };
};
type Entry = {
  id: string;
  mode: string;
  mains: [number, number][];
  lanes: { name: string; clusters: number[][] }[];
};
type MapData = { points: { name: string; x: number; y: number; r: number }[]; layers: Entry[] };

const API = "https://squadcalc.app/api/get/layer?name=";
const VERSION = process.env.SQC_VERSION ?? "46.2.0";
const PAUSE = 1500;
const NEAR = 30;
const SAME = 5;

const root = new URL("../", import.meta.url);
const file = new URL("src/data/layers.json", root);
const cache = new URL("node_modules/.cache/zones/", root);
mkdirSync(cache, { recursive: true });
const [map, ...ids] = process.argv.slice(2);
if (!map || !ids.length) {
  console.log("usage: npm run layers -- <map> <layer> [layer...]");
  process.exit(1);
}

let requests = 0;
async function load(id: string): Promise<Layer> {
  const f = new URL(`${id}.json`, cache);
  if (!existsSync(f)) {
    if (requests++) await new Promise((r) => setTimeout(r, PAUSE));
    const res = await fetch(API + encodeURIComponent(id), {
      headers: { "x-app-version": VERSION, "user-agent": "squad-planner layers tool" },
    });
    if (!res.ok) throw new Error(`${id}: HTTP ${res.status}`);
    writeFileSync(f, await res.text());
  }
  return JSON.parse(readFileSync(f, "utf8"));
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const maps = JSON.parse(readFileSync(file, "utf8")) as Record<string, MapData>;
const data: MapData = (maps[map] ??= { points: [], layers: [] });

for (const id of ids) {
  const L = await load(id);
  const [a, b] = L.mapTextureCorners;
  const x0 = Math.min(a.location_x, b.location_x);
  const y0 = Math.min(a.location_y, b.location_y);
  const at = (o: Point): [number, number] => [
    Math.round((o.location_x - x0) / 100),
    Math.round((o.location_y - y0) / 100),
  ];
  const point = (o: Point) => {
    const [x, y] = at(o);
    const d = (p: { x: number; y: number }) => Math.hypot(p.x - x, p.y - y);
    const i = data.points.findIndex(
      (p) => (norm(p.name) === norm(o.name) && d(p) < NEAR) || d(p) < SAME,
    );
    if (i >= 0) return i;
    const r = Math.max(0, ...(o.objects ?? []).map((z) => Number(z.sphereRadius) / 100 || 0));
    data.points.push({ name: o.name, x, y, r: Math.round(r) || 50 });
    return data.points.length - 1;
  };
  const O = L.objectives;
  const main = (k: string) => /Main$/.test(k);
  const cluster = (k: string) => (O[k].points ?? [O[k]]).map(point);
  const c = L.capturePoints;
  let lanes: Entry["lanes"];
  if (c.type === "RAASLane Graph")
    lanes = c.lanes!.listOfLanes.map((name) => ({
      name,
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
    mains: [at(O["00-Team1 Main"]), at(O["Z-Team2 Main"])],
    lanes,
  };
  data.layers = [...data.layers.filter((l) => l.id !== id), entry].sort((p, q) =>
    p.id.localeCompare(q.id),
  );
  console.log(`${id}: ${lanes.length} lanes, ${lanes.flatMap((l) => l.clusters).length} clusters`);
}

const style = await resolveConfig(file);
writeFileSync(file, await format(JSON.stringify(maps, null, 2), { ...style, parser: "json" }));
console.log(`${map}: ${data.points.length} points, ${data.layers.length} layers`);
