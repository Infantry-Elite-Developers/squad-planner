import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import borders from "../src/data/borders.json" with { type: "json" };
import layers from "../src/data/layers.json" with { type: "json" };
import places from "./ground-maps.json" with { type: "json" };
import {
  BRIDGE,
  encodeGround,
  FENCE,
  KINDS,
  OPEN_GAP,
  RAMP,
  WALL,
  type Ground,
} from "../src/map/ground.ts";
import { readDepthGrid } from "../src/map/navigationDepth.ts";
import { isRoad, isWater, readSolids, type Solids } from "./solids.ts";
import {
  BORED,
  buildSurface,
  FINE,
  LOW,
  NONE,
  OPEN,
  OVER,
  SHUT,
  SIDE,
  TOP,
  type Surface,
} from "./surface.ts";

const STEP = 2;
const REACH = OPEN_GAP / 10;
const MARGIN = 60;
const FOOT = 8;
const HARD_ALL = 1;
const HARD_FOOT = 2;
const BENDS = 4;
const AROUND = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-2, 0],
  [2, 0],
  [0, -2],
  [0, 2],
];
const EDGE = 0.6;
const EASE = 0.2;
const BLUR = 0.36;
const TANK = 19;
const STEEP = 1;
const DROP = 1.3;
const DEEP = 60;
const THIN = 1;
const SOFT = 2;
const ROOF = 4;

const [dumps, solidsDir, reliefs, ...only] = process.argv.slice(2);
if (!reliefs) {
  console.log("usage: npm run ground -- <surface folder> <solids folder> <relief folder> [map...]");
  process.exit(1);
}
const folderUrl = (s: string) => pathToFileURL(s.replace(/[\\/]*$/, "/"));
const data = new URL("../public/navigation/", import.meta.url);
const listFile = new URL("../src/data/navigation-ground-maps.json", import.meta.url);
const sizes = new Map(
  [
    ...readFileSync(new URL("../src/map/maps.ts", import.meta.url), "utf8").matchAll(
      /id: "(\w+)",[^}]*?width: (\d+),\s*height: (\d+)/g,
    ),
  ].map(([, id, width, height]) => [id, [Number(width), Number(height)]]),
);
const buffer = (b: Buffer) => new Uint8Array(b).buffer;
const KIND = new Map(KINDS.map((name, i) => [name, i]));
const ALIKE: [RegExp, string][] = [
  [/asphalt/, "asphalt"],
  [/dirtgravel|gravel/, "dirtgravel"],
  [/rock/, "rock"],
  [/sand/, "sand"],
  [/mud(?!wall)/, "mud_light"],
  [/snow/, "snow"],
  [/^dirt/, "dirt"],
  [/grass|leaf/, "grass"],
];
const HARD = new Set(["asphalt", "asphaltwet", "concrete", "brick"].map((k) => KIND.get(k)!));
const kindOf = (name: string) => {
  const plain = name.toLowerCase().replace(/^physmat_/, "");
  return KIND.get(plain) ?? KIND.get(ALIKE.find(([like]) => like.test(plain))?.[1] ?? "") ?? 0;
};
const solidKind = (surface: string, road: boolean) =>
  kindOf(surface.split(",").find(Boolean) ?? "") || KIND.get(road ? "asphalt" : "concrete")!;

function readCover(folder: string, x0: number, y0: number, width: number, height: number) {
  const fine = new Uint8Array(width * height);
  const known = new Uint8Array(width * height);
  const text = gunzipSync(readFileSync(new URL(`${folder}.gz`, folderUrl(dumps)))).toString(
    "latin1",
  );
  let from = 0;
  while (from < text.length) {
    const end = text.indexOf("\n", from);
    const line = text.slice(from, end < 0 ? text.length : end).trimEnd();
    from = end < 0 ? text.length : end + 1;
    const f = line.split("\t");
    if (f[0] !== "T") continue;
    const [px, py, sx, sy, yaw, tx, ty, scale, side] = f.slice(1, 10).map(Number);
    const names = f[10].split(",").map((n) => kindOf(n));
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
        fine[i] ||= kind;
        known[i] = 1;
      }
  }
  return { fine, known };
}

function readRelief(id: string) {
  const b = gunzipSync(readFileSync(new URL(`${id}.gz`, folderUrl(reliefs))));
  const [w, h] = [b.readInt32LE(0), b.readInt32LE(4)];
  const z = new Float32Array(w * h);
  for (let i = 0; i < z.length; i++) {
    const v = b.readInt16LE(8 + i * 2);
    z[i] = v === -32768 ? NaN : v / 20;
  }
  return (x: number, y: number) => {
    const u = Math.max(0, Math.min(w - 1.001, x / 2));
    const v = Math.max(0, Math.min(h - 1.001, y / 2));
    const [c, r] = [Math.floor(u), Math.floor(v)];
    const [a, d] = [u - c, v - r];
    const i = r * w + c;
    return (z[i] * (1 - a) + z[i + 1] * a) * (1 - d) + (z[i + w] * (1 - a) + z[i + w + 1] * a) * d;
  };
}

function waterLevels({ strips, waters, sea }: Solids, cols: number, rows: number) {
  const level = new Float32Array(cols * rows).fill(sea ?? -Infinity);
  const raise = (points: [number, number][], z: (x: number, y: number) => number) => {
    const xs = points.map(([x]) => x / STEP);
    const ys = points.map(([, y]) => y / STEP);
    const right = Math.min(cols - 1, Math.ceil(Math.max(...xs)));
    const bottom = Math.min(rows - 1, Math.ceil(Math.max(...ys)));
    for (let r = Math.max(0, Math.floor(Math.min(...ys))); r <= bottom; r++)
      for (let c = Math.max(0, Math.floor(Math.min(...xs))); c <= right; c++) {
        const [x, y] = [(c + 0.5) * STEP, (r + 0.5) * STEP];
        let inside = false;
        for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
          const [ax, ay] = points[i];
          const [bx, by] = points[j];
          if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
        }
        const i = r * cols + c;
        if (inside) level[i] = Math.max(level[i], z(x, y));
      }
  };
  for (const { outline, z } of waters) raise(outline, () => z);
  for (const { mesh, spots } of strips) {
    if (!isWater(mesh)) continue;
    for (let k = 0; k + 1 < spots.length; k++) {
      const [a, b] = [spots[k], spots[k + 1]];
      const long = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
      raise(
        [
          [a.x + a.nx * a.half, a.y + a.ny * a.half],
          [b.x + b.nx * b.half, b.y + b.ny * b.half],
          [b.x - b.nx * b.half, b.y - b.ny * b.half],
          [a.x - a.nx * a.half, a.y - a.ny * a.half],
        ],
        (x, y) => {
          const t = ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / long;
          return a.high + (b.high - a.high) * Math.max(0, Math.min(1, t));
        },
      );
    }
  }
  return level;
}

function seaFromDepths(
  id: string,
  relief: (x: number, y: number) => number,
  max: [number, number],
) {
  let file;
  try {
    file = readFileSync(new URL(`${id}-depth.bin`, data));
  } catch {
    return;
  }
  const depth = readDepthGrid(buffer(file));
  const found: number[] = [];
  for (let y = 5; y < max[1]; y += 10)
    for (let x = 5; x < max[0]; x += 10) {
      const d = depth?.({ x, y });
      if (d && d.depth > 0.5 && d.depth < 12) found.push(relief(x, y) + d.depth);
    }
  found.sort((a, b) => a - b);
  const at = (share: number) => found[Math.floor(found.length * share)];
  return found.length > 50 ? { low: at(0.2), middle: at(0.5), high: at(0.8) } : undefined;
}

const listed = new Set<string>(JSON.parse(readFileSync(listFile, "utf8")));
for (const [id, [folder, x0, y0]] of Object.entries(places) as [
  string,
  [string, number, number],
][]) {
  if (only.length && !only.includes(id)) continue;
  const began = Date.now();
  const [width, height] = sizes.get(id)!;
  const relief = readRelief(id);
  const solids = readSolids(folderUrl(solidsDir), folder, x0, y0);
  const known = seaFromDepths(id, relief, [width, height]);
  if (solids.sea === undefined && known && known.high - known.low < 0.6) solids.sea = known.middle;
  const surface = buildSurface(solids, width, height, relief, solidKind);
  const { kind, depth, gap, slope, wet, under } = cells(
    surface,
    solids,
    relief,
    readCover(folder, x0, y0, width, height),
    width,
    height,
  );
  const cols = Math.ceil(width / STEP);
  const rows = Math.ceil(height / STEP);
  const far = beyond(id, cols, rows);
  for (let i = 0; i < far.length; i++) if (far[i]) kind[i] = depth[i] = gap[i] = slope[i] = 0;
  const packed = gzipSync(
    encodeGround({ step: STEP, cols, rows, kind, depth, gap, slope, under }),
    {
      level: 9,
    },
  );
  writeFileSync(new URL(`${id}-ground.bin`, data), packed);
  listed.add(id);
  console.log(
    `${id}: ${(packed.length / 1e6).toFixed(2)} МБ, объектов ${solids.bodies.length}, ` +
      `море ${solids.sea?.toFixed(1)} (по глубинам ${known?.low.toFixed(1)}..${known?.high.toFixed(1)}), ` +
      `вода ${((wet / cols / rows) * 100).toFixed(1)}%, под мостами ${under?.cell.length ?? 0} клеток, ` +
      `мост без въезда ${(surface.adrift.length / 4).toFixed(0)} м², ${Math.round((Date.now() - began) / 1000)} с`,
  );
}
writeFileSync(listFile, JSON.stringify([...listed].sort(), null, 2) + "\n");

function beyond(id: string, cols: number, rows: number) {
  const outlines = borders as unknown as Record<string, [number, number][]>;
  const all = (layers as unknown as Record<string, { layers: { id: string }[] }>)[id]?.layers ?? [];
  const rings = [id, ...all.map((layer) => layer.id)].map((key) => outlines[key]);
  const out = new Uint8Array(cols * rows);
  const known = rings.filter((ring) => ring?.length > 2);
  if (!known.length || all.some((layer) => !outlines[layer.id] && !outlines[id])) return out;
  out.fill(1);
  const pad = MARGIN / STEP;
  for (const ring of new Map(known.map((r) => [JSON.stringify(r), r])).values()) {
    const cuts = (y: number) => {
      const xs: number[] = [];
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [ax, ay] = ring[i];
        const [bx, by] = ring[j];
        if (ay > y !== by > y) xs.push((((bx - ax) * (y - ay)) / (by - ay) + ax) / STEP);
      }
      return xs.sort((a, b) => a - b);
    };
    for (let r = -pad; r < rows + pad; r++) {
      const xs = cuts((r + 0.5) * STEP);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let d = -pad; d <= pad; d++) {
          if (r + d < 0 || r + d >= rows) continue;
          const from = Math.max(0, Math.floor(xs[k] - pad));
          const to = Math.min(cols, Math.ceil(xs[k + 1] + pad));
          if (from < to) out.fill(0, (r + d) * cols + from, (r + d) * cols + to);
        }
    }
  }
  return out;
}

type Layers = Pick<Ground, "kind" | "depth" | "gap" | "slope">;
type View = Layers & { level: Float32Array };

function cells(
  surface: Surface,
  solids: Solids,
  relief: (x: number, y: number) => number,
  cover: { fine: Uint8Array },
  width: number,
  height: number,
) {
  const cols = Math.ceil(width / STEP);
  const rows = Math.ceil(height / STEP);
  const water = waterLevels(solids, cols, rows);
  const top = view(surface, relief, cover, width, height, water, solids.strips, false);
  const near = new Uint8Array(cols * rows);
  const tunnel = new Uint8Array(cols * rows);
  const per = STEP / FINE;
  const wide = SIDE / per;
  for (let by = 0; by * wide < rows; by++)
    for (let bx = 0; bx * wide < cols; bx++) {
      const below = surface.block(bx * SIDE, by * SIDE)?.below;
      if (!below) continue;
      for (let i = 0; i < below.state.length; i++) {
        if (below.state[i] === NONE) continue;
        const c = bx * wide + Math.floor((i % SIDE) / per);
        const r = by * wide + Math.floor(i / SIDE / per);
        if (below.walls[i] & BORED && c < cols && r < rows) tunnel[r * cols + c] = 1;
        for (let y = Math.max(0, r - 2); y <= Math.min(rows - 1, r + 2); y++)
          for (let x = Math.max(0, c - 2); x <= Math.min(cols - 1, c + 2); x++)
            near[y * cols + x] = 1;
      }
    }
  const picked: number[] = [];
  for (let i = 0; i < near.length; i++) if (near[i]) picked.push(i);
  const { kind, depth, gap, slope, level } = top;
  const under: number[] = [];
  const bored: number[] = [];
  const swapped = new Set<number>();
  if (picked.length) {
    const low = view(surface, relief, cover, width, height, water, solids.strips, true, picked);
    for (const i of picked) {
      if (Number.isNaN(low.level[i])) continue;
      if (Math.abs(low.level[i] - level[i]) < 0.3) {
        const freed = low.gap[i] > gap[i] || (kind[i] & WALL && !(low.kind[i] & WALL));
        if (kind[i] & BRIDGE || !freed) continue;
        swapped.add(i);
        [kind[i], depth[i], gap[i], slope[i]] = [
          low.kind[i],
          low.depth[i],
          low.gap[i],
          low.slope[i],
        ];
      } else if (level[i] > low.level[i] + 1.5) {
        if (tunnel[i]) bored.push(i);
        kind[i] |= BRIDGE;
        depth[i] = 0;
        under.push(i);
      }
    }
    const hills = new Set(bored);
    for (const i of bored)
      for (const y of [-cols, 0, cols])
        for (const x of [-1, 0, 1])
          if (level[i + y + x] > low.level[i] + 1.5) {
            kind[i + y + x] |= BRIDGE;
            hills.add(i + y + x);
          }
    for (let i = 0; i < kind.length; i++) {
      if (!(kind[i] & BRIDGE)) continue;
      const most = hills.has(i) ? DROP * 2 : 1;
      const c = i % cols;
      for (const j of [i - 1, i + 1, i - cols, i + cols]) {
        if (j < 0 || j >= kind.length || Math.abs((j % cols) - c) > 1 || kind[j] & BRIDGE) continue;
        if (Math.abs(level[i] - level[j]) <= most && !swapped.has(j)) gap[j] |= RAMP;
      }
    }
    return {
      ...top,
      under: {
        cell: Uint32Array.from(under),
        kind: Uint8Array.from(under, (i) => low.kind[i] & ~BRIDGE),
        depth: Uint8Array.from(under, (i) => low.depth[i]),
        gap: Uint8Array.from(under, (i) => low.gap[i]),
        slope: Uint8Array.from(under, (i) => low.slope[i]),
      },
    };
  }
  return { ...top, under: undefined };
}

function view(
  surface: Surface,
  relief: (x: number, y: number) => number,
  cover: { fine: Uint8Array },
  width: number,
  height: number,
  water: Float32Array,
  roads: Solids["strips"],
  below: boolean,
  only?: number[],
): View & { wet: number } {
  const cols = Math.ceil(width / STEP);
  const rows = Math.ceil(height / STEP);
  const kind = new Uint8Array(cols * rows);
  const depth = new Uint8Array(cols * rows);
  const gap = new Uint8Array(cols * rows).fill(REACH * 10);
  const slope = new Uint8Array(cols * rows);
  const level = new Float32Array(cols * rows);
  const raised = new Uint8Array(cols * rows);
  const foot = new Uint8Array(cols * rows).fill(REACH * 10);
  const read = (fx: number, fy: number) => {
    if (fx < 0 || fy < 0 || fx >= surface.cols || fy >= surface.rows) return;
    const b = surface.block(fx, fy);
    if (!b) return;
    const i = (fy % SIDE) * SIDE + (fx % SIDE);
    return { b: below && b.below && b.below.state[i] !== NONE ? b.below : b, i };
  };
  const heightAt = (fx: number, fy: number) => {
    const at = read(fx, fy);
    return at ? at.b.level[at.i] : relief((fx + 0.5) * FINE, (fy + 0.5) * FINE);
  };
  const obstacle = (fx: number, fy: number) => {
    const at = read(fx, fy);
    if (!at) return 0;
    const state = at.b.state[at.i];
    const flags = at.b.walls[at.i];
    if (state === SHUT) return (flags & SOFT ? BENDS : HARD_ALL) | (flags & THIN ? 0 : HARD_FOOT);
    if (state === LOW) return flags & SOFT ? BENDS : HARD_ALL;
    const z = at.b.level[at.i];
    let out = flags & ROOF && (state === OPEN || state === TOP) ? HARD_ALL : 0;
    for (const [dx, dy] of AROUND) {
      const [x, y] = [fx + dx, fy + dy];
      const near = read(x, y);
      const theirs = near ? near.b.state[near.i] : OPEN;
      if (theirs === SHUT || theirs === LOW || (state === OPEN && theirs === OPEN)) continue;
      const step = Math.abs(heightAt(x, y) - z);
      if (Math.abs(dx) + Math.abs(dy) > 1) {
        const middle = Math.abs(heightAt(fx + dx / 2, fy + dy / 2) - z);
        if (Math.max(middle, step - middle) > DROP) continue;
        if (step > STEEP) out |= HARD_ALL;
      } else if (step > EDGE) out |= HARD_ALL;
      if (step > DROP) out |= HARD_ALL | HARD_FOOT;
    }
    return out;
  };

  const RIM = REACH / FINE;
  const full = SIDE + RIM * 2;
  const wide = Math.ceil(surface.cols / SIDE);
  const maps = new Map<number, { hard: Float32Array; soft: Float32Array; foot: Float32Array }>();
  const DISC: [number, number, number][] = [];
  for (let y = -RIM; y <= RIM; y++)
    for (let x = -RIM; x <= RIM; x++) {
      const far = Math.hypot(x, y) * FINE;
      if (far < REACH) DISC.push([x, y, far]);
    }
  const clear = (bx: number, by: number) => {
    const key = by * wide + bx;
    const known = maps.get(key);
    if (known) return known;
    let any = false;
    for (let y = -1; y <= 1; y++)
      for (let x = -1; x <= 1; x++) {
        const [fx, fy] = [(bx + x) * SIDE, (by + y) * SIDE];
        if (fx >= 0 && fy >= 0 && fx < surface.cols && fy < surface.rows)
          any ||= !!surface.block(fx, fy);
      }
    const size = any ? SIDE * SIDE : 0;
    const out = {
      hard: new Float32Array(size).fill(REACH),
      soft: new Float32Array(size).fill(REACH),
      foot: new Float32Array(size).fill(REACH),
    };
    for (let k = 0; any && k < full * full; k++) {
      const [x, y] = [(k % full) - RIM, Math.floor(k / full) - RIM];
      const what = obstacle(bx * SIDE + x, by * SIDE + y);
      if (!what) continue;
      for (const [dx, dy, far] of DISC) {
        const [cx, cy] = [x + dx, y + dy];
        if (cx < 0 || cy < 0 || cx >= SIDE || cy >= SIDE) continue;
        const i = cy * SIDE + cx;
        if (what & HARD_ALL && far < out.hard[i]) out.hard[i] = far;
        if (what & BENDS && far < out.soft[i]) out.soft[i] = far;
        if (what & HARD_FOOT && far < out.foot[i]) out.foot[i] = far;
      }
    }
    if (maps.size > wide * 3) maps.delete(maps.keys().next().value!);
    maps.set(key, out);
    return out;
  };
  const room = (fx: number, fy: number, name: "hard" | "soft" | "foot") => {
    if (fx < 0 || fy < 0 || fx >= surface.cols || fy >= surface.rows) return 0;
    const list = clear(Math.floor(fx / SIDE), Math.floor(fy / SIDE))[name];
    return list.length ? list[(fy % SIDE) * SIDE + (fx % SIDE)] : REACH;
  };

  const per = STEP / FINE;
  const middle = [per / 2 - 1, per / 2];
  let wet = 0;
  const each = (i: number) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const [mx, my] = [c * per + per / 2, r * per + per / 2];
    const tally = new Map<number, number>();
    let over = 0;
    let body = 0;
    let z = -Infinity;
    for (let fy = r * per; fy < (r + 1) * per; fy++)
      for (let fx = c * per; fx < (c + 1) * per; fx++) {
        const at = read(fx, fy);
        const state = at ? at.b.state[at.i] : OPEN;
        if (state === SHUT || state === LOW) continue;
        if (state === OVER) over++;
        if (state !== OPEN) body++;
        const [x, y] = [Math.floor(fx * FINE), Math.floor(fy * FINE)];
        const k =
          (at && at.b.kind[at.i]) || (x < width && y < height ? cover.fine[y * width + x] : 0);
        tally.set(k, (tally.get(k) ?? 0) + 1);
        if (below && state === OVER) continue;
        if (Math.abs(fx + 0.5 - mx) < 1 && Math.abs(fy + 0.5 - my) < 1)
          z = Math.max(z, heightAt(fx, fy));
      }
    if (z === -Infinity) z = heightAt(mx, my);
    level[i] = z;
    if (body) raised[i] = 1;
    const order = [...tally].sort((a, b) => b[1] - a[1]);
    const paved = order.find(([k, n]) => HARD.has(k) && n >= 4)?.[0];
    kind[i] = paved ?? order.find(([k]) => k)?.[0] ?? 0;
    if (over >= 4) kind[i] |= BRIDGE;
    else if (water[i] > z + 0.04) {
      depth[i] = Math.min(DEEP, Math.max(1, Math.round((water[i] - z) / 0.05)));
      wet++;
    }
    let [hard, soft, walk] = [0, 0, 0];
    for (const y of middle)
      for (const x of middle) {
        const [fx, fy] = [c * per + x, r * per + y];
        hard = Math.max(hard, room(fx, fy, "hard"));
        soft = Math.max(soft, room(fx, fy, "soft"));
        walk = Math.max(walk, room(fx, fy, "foot"));
      }
    if (Number.isNaN(z)) [hard, walk] = [0, 0];
    if (soft < hard && hard >= 1.6) kind[i] |= FENCE;
    gap[i] = Math.floor(Math.min(hard, soft) * 10);
    foot[i] = Math.floor(walk * 10);
  };
  if (only) {
    level.fill(NaN);
    only.forEach(each);
  } else for (let i = 0; i < level.length; i++) each(i);
  widen(gap, 14);
  seal(foot);
  for (let i = 0; i < foot.length; i++) if (foot[i] < FOOT) kind[i] |= WALL;

  function joined(
    from: number,
    to: number,
    i: number,
    j: number,
    space: (fx: number, fy: number) => number,
    least: number,
  ) {
    const left = Math.min(i % cols, j % cols) * per - 2;
    const topRow = Math.min(Math.floor(i / cols), Math.floor(j / cols)) * per - 2;
    const right = (Math.max(i % cols, j % cols) + 1) * per + 1;
    const bottom = (Math.max(Math.floor(i / cols), Math.floor(j / cols)) + 1) * per + 1;
    const seen = new Set([from]);
    for (const at of seen) {
      if (at === to) return true;
      const [x, y] = [at % surface.cols, Math.floor(at / surface.cols)];
      for (const [nx, ny] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ])
        if (nx >= left && ny >= topRow && nx <= right && ny <= bottom)
          if (space(nx, ny) >= least) seen.add(ny * surface.cols + nx);
    }
    return false;
  }

  function middleOf(i: number, space: (fx: number, fy: number) => number) {
    let [best, at] = [-1, 0];
    for (const y of middle)
      for (const x of middle) {
        const [fx, fy] = [(i % cols) * per + x, Math.floor(i / cols) * per + y];
        const found = space(fx, fy);
        if (found > best) [best, at] = [found, fy * surface.cols + fx];
      }
    return at;
  }

  function seal(list: Uint8Array) {
    const space = (fx: number, fy: number) => room(fx, fy, "foot");
    const spot = (i: number) => middleOf(i, space);
    const tight = (i: number) => list[i] >= FOOT && list[i] < 19;
    for (let i = 0; i < list.length; i++) {
      if (list[i] < FOOT) continue;
      for (const j of [i + 1, i + cols]) {
        if (j >= list.length || (j === i + 1 && !(j % cols)) || list[j] < FOOT) continue;
        if (!tight(i) && !tight(j)) continue;
        if (joined(spot(i), spot(j), i, j, space, 0.6)) continue;
        list[list[j] < list[i] ? j : i] = 0;
        if (!list[i]) break;
      }
    }
  }

  function widen(list: Uint8Array, need: number) {
    const space = (fx: number, fy: number) =>
      Math.min(room(fx, fy, "hard"), room(fx, fy, "soft")) + BLUR;
    const spaceAt = (spot: number) => space(spot % surface.cols, Math.floor(spot / surface.cols));
    const best = new Map<number, number>();
    const { lane, along } = lanes(space, need / 10 - EASE);
    const spots = only ?? Array.from({ length: list.length }, (_, i) => i);
    for (const i of spots) {
      if (Number.isNaN(level[i])) continue;
      const own = lane.get(i);
      if (own !== undefined) best.set(i, own);
      if (own !== undefined || list[i] >= TANK) continue;
      let most = list[i] / 10 + 0.05;
      for (let k = 0; k < per * per; k++) {
        const fx = (i % cols) * per + (k % per);
        const fy = Math.floor(i / cols) * per + Math.floor(k / per);
        const found = space(fx, fy);
        if (found <= most || found * 10 < need) continue;
        most = found + 0.05;
        best.set(i, fy * surface.cols + fx);
      }
    }
    const cap = new Map<number, number>();
    const spotOf = (i: number) => best.get(i) ?? middleOf(i, space);
    const size = (i: number) => {
      const spot = best.get(i);
      const wide = spot === undefined ? list[i] : (spaceAt(spot) + (lane.has(i) ? EASE : 0)) * 10;
      const least = lane.has(i) ? need : 0;
      const whole = Math.max(least, wide > TANK - 0.5 ? TANK : 0, Math.floor(wide));
      return Math.min(cap.get(i) ?? 255, spot === undefined ? list[i] : whole);
    };
    const linked = (i: number, j: number) => {
      if (along.has(Math.min(i, j) * 2 + (Math.abs(i - j) === 1 ? 0 : 1))) return true;
      const least = Math.min(size(i), size(j)) < TANK ? need / 10 : (TANK - 1) / 10;
      return joined(spotOf(i), spotOf(j), i, j, space, least);
    };
    const around = (i: number) =>
      [i - 1, i + 1, i - cols, i + cols].filter(
        (j) =>
          j >= 0 && j < list.length && Math.abs((j % cols) - (i % cols)) < 2 && size(j) >= need,
      );
    const moved = new Set<number>();
    const move = (i: number) => {
      if (moved.has(i) || lane.has(i)) return false;
      moved.add(i);
      const [before, limit] = [best.get(i), size(i) < TANK ? need : TANK - 0.5];
      const options = Array.from({ length: per * per }, (_, k) => {
        const fy = Math.floor(i / cols) * per + Math.floor(k / per);
        return fy * surface.cols + (i % cols) * per + (k % per);
      }).filter((spot) => spaceAt(spot) * 10 >= limit);
      for (const spot of options.sort((a, b) => spaceAt(b) - spaceAt(a))) {
        best.set(i, spot);
        if (around(i).every((j) => linked(i, j))) return true;
      }
      if (before === undefined) best.delete(i);
      else best.set(i, before);
      return false;
    };
    const queue = [...best.keys()];
    for (const i of queue) {
      if (!(size(i) >= need)) continue;
      const c = i % cols;
      for (const j of [i - 1, i + 1, i - cols, i + cols]) {
        if (j < 0 || j >= list.length || Math.abs((j % cols) - c) > 1) continue;
        if (size(j) < need || linked(i, j) || move(i) || move(j)) continue;
        const keep = lane.has(i) !== lane.has(j) ? lane.has(i) : best.has(j) && list[j] < list[i];
        const weaker = keep ? j : i;
        if (size(weaker) >= TANK) {
          cap.set(weaker, TANK - 1);
          moved.delete(weaker);
        } else if (lane.has(weaker)) continue;
        else if (!best.has(weaker)) cap.set(weaker, need - 4);
        else best.delete(weaker);
        queue.push(weaker, ...[weaker - 1, weaker + 1, weaker - cols, weaker + cols]);
        if (weaker === i) break;
      }
    }
    for (const i of new Set([...best.keys(), ...cap.keys()])) {
      list[i] = size(i);
      if (list[i] >= TANK) kind[i] &= ~FENCE;
    }
  }

  function lanes(space: (fx: number, fy: number) => number, least: number) {
    const lane = new Map<number, number>();
    const wide = new Map<number, number>();
    const along = new Set<number>();
    const picked = only && new Set(only);
    for (const { mesh, spots } of roads) {
      if (!isRoad(mesh.name)) continue;
      for (let k = 0; k + 1 < spots.length; k++) {
        const [a, b] = [spots[k], spots[k + 1]];
        let before = -1;
        const parts = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.2));
        for (let n = 0; n <= parts; n++) {
          const x = Math.floor((a.x + ((b.x - a.x) * n) / parts) / FINE);
          const y = Math.floor((a.y + ((b.y - a.y) * n) / parts) / FINE);
          if (x < 0 || y < 0 || x >= surface.cols || y >= surface.rows) continue;
          const i = Math.floor(y / per) * cols + Math.floor(x / per);
          if (picked && !picked.has(i)) continue;
          const high = a.high + ((b.high - a.high) * n) / parts;
          const add = (cell: number, fx: number, fy: number) => {
            const near = space(fx, fy);
            if (near <= (wide.get(cell) ?? 0)) return;
            wide.set(cell, near);
            lane.set(cell, fy * surface.cols + fx);
          };
          if (Math.abs(heightAt(x, y) - high) > 1 || space(x, y) < least) {
            before = -1;
            continue;
          }
          for (const [dx, dy] of [[0, 0], ...AROUND, ...AROUND.map(([u, v]) => [-u, -v])]) {
            const [fx, fy] = [x + Math.sign(dx), y + Math.sign(dy)];
            if (Math.floor(fy / per) * cols + Math.floor(fx / per) === i) add(i, fx, fy);
          }
          if (before >= 0 && before !== i) {
            const link = (p: number, q: number) =>
              along.add(Math.min(p, q) * 2 + (Math.abs(p - q) === 1 ? 0 : 1));
            const [from, to] = [before % cols, i % cols];
            if (from !== to && Math.floor(before / cols) !== Math.floor(i / cols)) {
              const corner = Math.floor(before / cols) * cols + to;
              if (!wide.has(corner)) {
                wide.set(corner, least);
                const inside = (v: number, cell: number) =>
                  Math.min((cell + 1) * per - 1, Math.max(cell * per, v));
                lane.set(
                  corner,
                  inside(y, Math.floor(before / cols)) * surface.cols + inside(x, to),
                );
              }
              link(before, corner);
              link(corner, i);
            } else link(before, i);
          }
          before = i;
        }
      }
    }
    return { lane, along };
  }

  const known = (i: number) => !Number.isNaN(level[i]);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (only && !known(i)) continue;
      const steep = (before: number, after: number, a: boolean, b: boolean) => {
        a &&= known(before);
        b &&= known(after);
        const back = a ? Math.abs(level[i] - level[before]) : Infinity;
        const on = b ? Math.abs(level[after] - level[i]) : Infinity;
        if (!a && !b) return 0;
        if (raised[i] || (a && raised[before]) || (b && raised[after]))
          return Math.min(back, on) / STEP;
        return a && b
          ? Math.abs(level[after] - level[before]) / (2 * STEP)
          : Math.min(back, on) / STEP;
      };
      const grade = Math.hypot(
        steep(i - 1, i + 1, c > 0, c < cols - 1),
        steep(i - cols, i + cols, r > 0, r < rows - 1),
      );
      slope[i] = Math.min(255, Math.round((grade || 0) * 20));
    }
  return { kind, depth, gap, slope, level, wet };
}
