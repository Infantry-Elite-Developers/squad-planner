import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import places from "./ground-maps.json" with { type: "json" };
import {
  BRIDGE,
  DEEP_UNKNOWN,
  encodeGround,
  FENCE,
  KINDS,
  type Ground,
} from "../src/map/ground.ts";
import { readDepthGrid } from "../src/map/navigationDepth.ts";
import {
  alBasrahSurface,
  mappedWaterSurface,
  sdkSurface,
  type Surface,
} from "../src/map/navigationSurfaces.ts";
import type { Point } from "../src/map/coords.ts";

const STEP = 2;
const REACH = 2.5;
const TRUNK = 0.3;
const BOULDER = 1.5;
const TREE =
  /pine|spruce|birch|poplar|populus|oak|palm|tree|maple|aspen|cedar|willow|olive|walnut|scotspine/i;
const NOT_TREE =
  /small|plane|fallen|stump|log\d|bush|shrub|cluster_card|field|grass|branch|leaf|sapling|billboard|imposter/i;
const ROCK = /(rock|boulder|cliff).*(large|huge)|(large|huge).*(rock|boulder|cliff)/i;

const [dumps, ...only] = process.argv.slice(2);
if (!dumps) {
  console.log("usage: npm run ground -- <dump folder> [map...]");
  process.exit(1);
}
const dir = pathToFileURL(dumps.replace(/[\\/]*$/, "/"));
const data = new URL("../public/navigation/", import.meta.url);
const listFile = new URL("../src/data/navigation-ground-maps.json", import.meta.url);
const sizes = new Map(
  [
    ...readFileSync(new URL("../src/map/maps.ts", import.meta.url), "utf8").matchAll(
      /id: "(\w+)",[^}]*?width: (\d+),\s*height: (\d+)/g,
    ),
  ].map(([, id, width, height]) => [id, [Number(width), Number(height)]]),
);
const optional = (name: string) => {
  try {
    return readFileSync(new URL(name, data));
  } catch {
    return undefined;
  }
};
const buffer = (b: Buffer) => new Uint8Array(b).buffer;
const kindOf = (name: string) =>
  Math.max(0, KINDS.indexOf(name.toLowerCase().replace(/^physmat_/, "")));
const hard = new Set(["asphalt", "asphaltwet", "concrete", "brick"].map((k) => KINDS.indexOf(k)));
const WATER = 63;
const DEEP = 254;
const BROOK = 6;
const BESIDE = 10;
const BRIDGES: Record<string, [Point, Point, number][]> = {
  harju: [[{ x: 3607, y: 3119 }, { x: 3750, y: 2995 }, 5]],
  sanxian: [[{ x: 1172, y: 1599 }, { x: 1280, y: 1505 }, 5]],
  skorpo: [
    [{ x: 2590, y: 1547 }, { x: 2652, y: 1512 }, 5],
    [{ x: 3140, y: 1334 }, { x: 3235, y: 1328 }, 5],
  ],
};
const BUILT = /asphalt|concrete|brick|metal|wood|tile/i;

const aside = ({ x, y }: Point, a: Point, b: Point) => {
  const length = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  const along = (x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y);
  const t = length ? Math.max(0, Math.min(1, along / length)) : 0;
  return Math.hypot(x - a.x - t * (b.x - a.x), y - a.y - t * (b.y - a.y));
};

type Solid = { points: [number, number][]; radius: number; fence: boolean };

function readDump(folder: string, x0: number, y0: number, width: number, height: number) {
  const fine = new Uint8Array(width * height);
  const known = new Uint8Array(width * height);
  const tile = new Uint16Array(width * height);
  let tiles = 0;
  const solids: Solid[] = [];
  const text = gunzipSync(readFileSync(new URL(`${folder}.gz`, dir))).toString("latin1");
  let from = 0;
  let trees = 0;
  while (from < text.length) {
    const end = text.indexOf("\n", from);
    const line = text.slice(from, end < 0 ? text.length : end).trimEnd();
    from = end < 0 ? text.length : end + 1;
    const f = line.split("\t");
    if (f[0] === "M") {
      const tree = TREE.test(f[1]) && !NOT_TREE.test(f[1]);
      const rock = ROCK.test(f[1]);
      if (!tree && !rock) continue;
      for (const spot of f[3].split(";")) {
        const [x, y, scale] = spot.split(",").map(Number);
        const p: [number, number] = [(x - x0) / 100, (y - y0) / 100];
        if (p[0] < 0 || p[1] < 0 || p[0] > width || p[1] > height) continue;
        solids.push({ points: [p], radius: (tree ? TRUNK : BOULDER) * scale, fence: false });
        trees++;
      }
      continue;
    }
    if (f[0] !== "T") continue;
    tiles++;
    const [px, py, sx, sy, yaw, tx, ty, scale, side] = f.slice(1, 10).map(Number);
    const names = f[10].split(",").map((n) => (/water/i.test(n) ? WATER : kindOf(n)));
    const cells = f[11] ? Buffer.from(f[11], "base64") : undefined;
    const quads = side - 1;
    const cos = Math.cos((yaw * Math.PI) / 180);
    const sin = Math.sin((yaw * Math.PI) / 180);
    const corners = [0, quads * scale].flatMap((a) =>
      [0, quads * scale].map((b) => {
        const u = (tx + a) * sx;
        const v = (ty + b) * sy;
        return [(px + u * cos - v * sin - x0) / 100, (py + u * sin + v * cos - y0) / 100];
      }),
    );
    const xs = corners.map(([x]) => x);
    const ys = corners.map(([, y]) => y);
    const left = Math.max(0, Math.floor(Math.min(...xs)));
    const right = Math.min(width, Math.ceil(Math.max(...xs)));
    const top = Math.max(0, Math.floor(Math.min(...ys)));
    const bottom = Math.min(height, Math.ceil(Math.max(...ys)));
    for (let y = top; y < bottom; y++)
      for (let x = left; x < right; x++) {
        const dx = x0 + (x + 0.5) * 100 - px;
        const dy = y0 + (y + 0.5) * 100 - py;
        const c = Math.floor(((dx * cos + dy * sin) / sx - tx) / scale);
        const r = Math.floor(((dy * cos - dx * sin) / sy - ty) / scale);
        if (c < 0 || r < 0 || c >= quads || r >= quads) continue;
        const i = y * width + x;
        const kind = names[cells ? cells[r * quads + c] : 0] ?? 0;
        if (kind || !fine[i]) fine[i] = kind;
        known[i] = 1;
        tile[i] = tiles;
      }
  }
  return { fine, known, tile, solids, trees };
}

function gaps(solids: Solid[], cols: number, rows: number) {
  const gap = new Float32Array(cols * rows).fill(REACH);
  const fence = new Uint8Array(cols * rows);
  for (const { points, radius, fence: soft } of solids) {
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    const pad = radius + REACH;
    const left = Math.max(0, Math.floor((Math.min(...xs) - pad) / STEP));
    const right = Math.min(cols - 1, Math.ceil((Math.max(...xs) + pad) / STEP));
    const top = Math.max(0, Math.floor((Math.min(...ys) - pad) / STEP));
    const bottom = Math.min(rows - 1, Math.ceil((Math.max(...ys) + pad) / STEP));
    for (let r = top; r <= bottom; r++)
      for (let c = left; c <= right; c++) {
        const x = (c + 0.5) * STEP;
        const y = (r + 0.5) * STEP;
        let inside = false;
        let near = Infinity;
        for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
          const [ax, ay] = points[i];
          const [bx, by] = points[j];
          if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
          near = Math.min(near, aside({ x, y }, { x: ax, y: ay }, { x: bx, y: by }));
        }
        const free = inside ? 0 : Math.max(0, near - radius);
        const i = r * cols + c;
        if (free < gap[i]) {
          gap[i] = free;
          fence[i] = soft ? 1 : 0;
        }
      }
  }
  return { gap, fence };
}

function spread(cells: Uint8Array, cols: number, rows: number, start: (v: number) => boolean) {
  const away = Float32Array.from(cells, (v) => (start(v) ? 0 : 1e6));
  const pull = (i: number, j: number, far: number) => {
    if (away[j] + far < away[i]) away[i] = away[j] + far;
  };
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (c) pull(i, i - 1, 1);
      if (r) pull(i, i - cols, 1);
      if (r && c) pull(i, i - cols - 1, Math.SQRT2);
      if (r && c < cols - 1) pull(i, i - cols + 1, Math.SQRT2);
    }
  for (let r = rows - 1; r >= 0; r--)
    for (let c = cols - 1; c >= 0; c--) {
      const i = r * cols + c;
      if (c < cols - 1) pull(i, i + 1, 1);
      if (r < rows - 1) pull(i, i + cols, 1);
      if (r < rows - 1 && c < cols - 1) pull(i, i + cols + 1, Math.SQRT2);
      if (r < rows - 1 && c) pull(i, i + cols - 1, Math.SQRT2);
    }
  return away;
}

const listed = new Set<string>(JSON.parse(readFileSync(listFile, "utf8")));
for (const [id, [folder, x0, y0]] of Object.entries(places) as [
  string,
  [string, number, number],
][]) {
  if (only.length && !only.includes(id)) continue;
  const [width, height] = sizes.get(id)!;
  let dump;
  try {
    dump = readDump(folder, x0, y0, width, height);
  } catch {
    console.log(`${id}: нет ${folder}.gz`);
    continue;
  }
  const { fine, known, tile, solids, trees } = dump;
  const cols = Math.ceil(width / STEP);
  const rows = Math.ceil(height / STEP);
  const kind = new Uint8Array(cols * rows);
  const depth = new Uint8Array(cols * rows);
  const coast = optional(`${id}-water.bin`);
  const depthFile = optional(`${id}-depth.bin`);
  const deep = depthFile && readDepthGrid(buffer(depthFile));
  const sea = coast && readDepthGrid(buffer(coast));
  const base: ((p: Point) => Surface) | undefined =
    id === "albasrah"
      ? alBasrahSurface(width, height, deep)
      : deep
        ? sdkSurface(id, width, height, deep)
        : undefined;
  const mapped = mappedWaterSurface(id, width, height);
  const sampled = optional(`${id}-materials.bin`);
  const sampledNames: string[] = sampled
    ? JSON.parse(optional(`${id}-materials.json`)!.toString())
    : [];
  const sampledStep = sampled?.readFloatLE(0) ?? 1;
  const sampledCols = sampled?.readUInt16LE(4) ?? 0;
  const sampledRows = sampled?.readUInt16LE(6) ?? 0;
  const sampledAt = ({ x, y }: Point) => {
    const c = Math.floor(x / sampledStep);
    const r = Math.floor(y / sampledStep);
    if (!sampled || c >= sampledCols || r >= sampledRows) return "";
    return sampledNames[sampled[8 + r * sampledCols + c] - 1] ?? "";
  };
  const tally = new Map<number, Map<string, number>>();
  for (let y = sampledStep / 2; y < height; y += sampledStep)
    for (let x = sampledStep / 2; x < width; x += sampledStep) {
      const t = tile[Math.floor(y) * width + Math.floor(x)];
      const name = sampledAt({ x, y });
      if (!t || /water/i.test(name)) continue;
      const names = tally.get(t) ?? new Map<string, number>();
      tally.set(t, names.set(name, (names.get(name) ?? 0) + 1));
    }
  const usual = new Map(
    [...tally].map(([t, names]) => [t, [...names].sort((a, b) => b[1] - a[1])[0][0]]),
  );
  const built = new Uint8Array(cols * rows);
  let blank = 0;
  let wet = 0;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const p = { x: Math.min(width, (c + 0.5) * STEP), y: Math.min(height, (r + 0.5) * STEP) };
      const seen = new Map<number, number>();
      let road = 0;
      let paved = 0;
      for (let y = r * STEP; y < Math.min(height, (r + 1) * STEP); y++)
        for (let x = c * STEP; x < Math.min(width, (c + 1) * STEP); x++) {
          const k = fine[y * width + x];
          if (!known[y * width + x]) continue;
          seen.set(k, (seen.get(k) ?? 0) + 1);
          if (hard.has(k)) [road, paved] = [road + 1, k];
        }
      const common = [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
      let k = road >= 2 ? paved : common;
      const old = sampledAt(p);
      if (k === WATER) k = 0;
      if (!k) k = /water/i.test(old) ? 0 : kindOf(old.split(".").at(-1) ?? "");
      if (!seen.size) blank++;
      const here = tile[Math.floor(p.y - 0.5) * width + Math.floor(p.x - 0.5)];
      const top = kindOf(old.split(".").at(-1) ?? "");
      if (hard.has(top) && old !== usual.get(here)) k = top;
      const m = mapped?.(p);
      const b = base?.(p);
      const wetOnTop = /water/i.test(old);
      const over = BRIDGES[id]?.some(([from, to, wide]) => aside(p, from, to) <= wide);
      if (b === "road" && !hard.has(k)) k = KINDS.indexOf("asphalt");
      if (over || m === "bridge" || b === "bridge") k |= BRIDGE;
      else if (typeof b === "object") depth[i] = Math.min(DEEP, Math.round(b.depth / 0.05));
      else if (
        b === "water" ||
        (m === "water" && (!old || wetOnTop)) ||
        (sea && sea(p)?.depth !== 0) ||
        (!base && wetOnTop)
      )
        depth[i] = DEEP_UNKNOWN;
      if (depth[i]) wet++;
      if (BUILT.test(old)) built[i] = 1;
      kind[i] = k;
    }
  const shore = spread(depth, cols, rows, (d) => d === 0);
  const water = spread(depth, cols, rows, (d) => d !== 0);
  for (let i = 0; i < depth.length; i++) {
    if (depth[i] === DEEP_UNKNOWN && shore[i] * STEP > BROOK) depth[i] = DEEP;
    if (built[i] && !depth[i] && water[i] * STEP <= BESIDE) kind[i] |= BRIDGE;
  }
  const old = optional(`${id}-obstacles.json`);
  for (const [type, ...points] of old ? JSON.parse(old.toString()) : [])
    solids.push({ points, radius: 0, fence: type === "fence" });
  const { gap, fence } = gaps(solids, cols, rows);
  const ground: Ground = {
    step: STEP,
    cols,
    rows,
    kind,
    depth,
    gap: Uint8Array.from(gap, (v, i) => {
      if (fence[i]) kind[i] |= FENCE;
      return Math.floor(v * 10);
    }),
  };
  const packed = gzipSync(encodeGround(ground), { level: 9 });
  writeFileSync(new URL(`${id}-ground.bin`, data), packed);
  listed.add(id);
  const share = (v: number) => `${((v / cols / rows) * 100).toFixed(1)}%`;
  console.log(
    `${id}: ${(packed.length / 1e6).toFixed(2)} МБ, деревьев и валунов ${trees}, ` +
      `вода ${share(wet)}, без ландшафта ${share(blank)}`,
  );
}
writeFileSync(listFile, JSON.stringify([...listed].sort(), null, 2) + "\n");
