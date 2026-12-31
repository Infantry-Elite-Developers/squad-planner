import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import borders from "../src/data/borders.json" with { type: "json" };
import layers from "../src/data/layers.json" with { type: "json" };
import { DECK, nearestOpen, timeField, trace, type Speeds } from "../src/map/field.ts";
import { BRIDGE, FENCE, GAP, type Ground } from "../src/map/ground.ts";
import type { Mobility } from "../src/map/navigation.ts";
import places from "./ground-maps.json" with { type: "json" };
import { apply, isRoad, isWater, PAINT_RISE, readSolids, type V3 } from "./solids.ts";

const SIDE = 4;
const SOFT = /fence|hedge|railing/i;
const FIRM = /concrete|brick|stone|wall|hesco|metal_gate/i;
const TREE =
  /tree|beech|siberian|euphratica|acacia|pine|spruce|birch|poplar|oak|palm|maple|aspen|cedar|willow|olive|walnut|almond/i;
const REACH = 60;
const VIEW = 120;
export type Spot = { x: number; y: number; z: number };
export type Node = { x: number; y: number; z: number; to: [number, number][] };
export const movers: Record<string, Mobility> = {
  пешком: { start: 0, kmh: 13, uphill: 0.6, downhill: 0.8, runningGear: 2, fordingDepth: 1.3 },
  грузовик: {
    start: 0,
    kmh: 64,
    uphill: 0.4,
    downhill: 0.55,
    clearance: 1.4,
    offRoad: 0.62,
    runningGear: 0,
    fordingDepth: 0.55,
  },
  танк: {
    start: 0,
    kmh: 50,
    uphill: 0.6,
    downhill: 0.7,
    clearance: 1.85,
    offRoad: 0.8,
    runningGear: 1,
    fordingDepth: 1,
  },
};

export const folderOf = (dir: string) => pathToFileURL(dir.replace(/[\\/]*$/, "/"));

export function createJudge(id: string, solidsDir: string, reliefs: string, ground: Ground) {
  const { cols, rows, step, kind, gap } = ground;
  const [folder, x0, y0] = (places as unknown as Record<string, [string, number, number]>)[id];
  const relief = gunzipSync(readFileSync(new URL(`${id}.gz`, folderOf(reliefs))));
  const [rw, rh] = [relief.readInt32LE(0), relief.readInt32LE(4)];
  const land = (x: number, y: number) => {
    const u = Math.max(0, Math.min(rw - 1.001, x / 2));
    const v = Math.max(0, Math.min(rh - 1.001, y / 2));
    const [c, r] = [Math.floor(u), Math.floor(v)];
    const z = (i: number, j: number) => {
      const n = relief.readInt16LE(8 + ((r + j) * rw + c + i) * 2);
      return n === -32768 ? NaN : n / 20;
    };
    const [a, b] = [u - c, v - r];
    return (z(0, 0) * (1 - a) + z(1, 0) * a) * (1 - b) + (z(0, 1) * (1 - a) + z(1, 1) * a) * b;
  };

  const solids = readSolids(folderOf(solidsDir), folder, x0, y0);

  const hash = new Map<number, number[]>();
  let tris = new Float32Array(9 << 20);
  let owner = new Int32Array(1 << 20);
  let count = 0;
  const names: { name: string; post: boolean; soft: boolean; surface: string }[] = [];
  const addTri = (p: number[], who: number) => {
    if (count * 9 === tris.length) {
      const more = new Float32Array(tris.length * 2);
      more.set(tris);
      tris = more;
      const owners = new Int32Array(owner.length * 2);
      owners.set(owner);
      owner = owners;
    }
    tris.set(p, count * 9);
    owner[count] = who;
    const xs = [p[0], p[3], p[6]];
    const ys = [p[1], p[4], p[7]];
    const right = Math.floor(Math.max(...xs) / SIDE);
    const bottom = Math.floor(Math.max(...ys) / SIDE);
    for (let r = Math.floor(Math.min(...ys) / SIDE); r <= bottom; r++)
      for (let c = Math.floor(Math.min(...xs) / SIDE); c <= right; c++) {
        if (r < 0 || c < 0 || r > 4000 || c > 4000) continue;
        const key = r * 4096 + c;
        const list = hash.get(key);
        if (list) list.push(count);
        else hash.set(key, [count]);
      }
    count++;
  };
  const enlist = ({ name, surface }: { name: string; surface: string }, across: number) =>
    names.push({
      name,
      surface: surface.split(",").find(Boolean) ?? "",
      post: across <= 1.6 || TREE.test(name),
      soft: SOFT.test(name) && !FIRM.test(name),
    }) - 1;
  for (const { mesh, pose, long } of solids.bodies) {
    const world = (p: V3) => apply(pose, p).map((v) => v / 100);
    if (mesh.corners && mesh.faces) {
      const w: number[][] = [];
      for (let i = 0; i < mesh.corners.length; i += 3)
        w.push(world([mesh.corners[i], mesh.corners[i + 1], mesh.corners[i + 2]]));
      const who = enlist(mesh, long ? 9 : across(w));
      for (let f = 0; f < mesh.faces.length; f += 3)
        addTri([...w[mesh.faces[f]], ...w[mesh.faces[f + 1]], ...w[mesh.faces[f + 2]]], who);
      continue;
    }
    for (const { points, planes } of mesh.shapes) {
      const w = points.map(world);
      const who = enlist(mesh, long ? 9 : across(w));
      for (const [a, b, c, d] of planes) {
        const on = points
          .map((p, i) => ({ p, i }))
          .filter(({ p }) => Math.abs(a * p[0] + b * p[1] + c * p[2] - d) < 2);
        if (on.length < 3) continue;
        const mid = [0, 1, 2].map((k) => on.reduce((s, { p }) => s + p[k], 0) / on.length);
        const u = [0, 1, 2].map((k) => on[0].p[k] - mid[k]);
        const v = [b * u[2] - c * u[1], c * u[0] - a * u[2], a * u[1] - b * u[0]];
        const turn = (p: V3) =>
          Math.atan2(
            v.reduce((s, q, k) => s + q * (p[k] - mid[k]), 0),
            u.reduce((s, q, k) => s + q * (p[k] - mid[k]), 0),
          );
        on.sort((m, n) => turn(m.p) - turn(n.p));
        for (let k = 1; k + 1 < on.length; k++)
          addTri([...w[on[0].i], ...w[on[k].i], ...w[on[k + 1].i]], who);
      }
    }
  }
  const held = (x: number, y: number, from: number, to: number) => {
    for (const t of hash.get(Math.floor(y / SIDE) * 4096 + Math.floor(x / SIDE)) ?? []) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = tris.subarray(t * 9, t * 9 + 9);
      const all = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / all;
      const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / all;
      const z = u * az + v * bz + (1 - u - v) * cz;
      if (u >= 0 && v >= 0 && u + v <= 1 && z < from && z > to) return true;
    }
    return false;
  };
  for (const { mesh, spots, painted } of solids.strips) {
    if (isWater(mesh) || !painted) continue;
    for (const spot of spots) {
      const g = land(spot.x, spot.y);
      if (spot.high > g + 0.1 && spot.high < g + PAINT_RISE)
        if (!held(spot.x, spot.y, spot.high + 0.4, g + 0.1)) spot.high = g + 0.02;
    }
  }
  for (const { mesh, spots } of solids.strips) {
    if (isWater(mesh)) continue;
    const who = enlist(mesh, 9);
    for (let k = 0; k + 1 < spots.length; k++) {
      const [a, b, c, d] = [spots[k], spots[k + 1]].flatMap((s) =>
        [-1, 1].map((q) => [s.x + s.nx * s.half * q, s.y + s.ny * s.half * q, s.high]),
      );
      addTri([...a, ...b, ...d], who);
      addTri([...a, ...d, ...c], who);
    }
  }

  function across(points: number[][]) {
    const span = (k: number) =>
      Math.max(...points.map((p) => p[k])) - Math.min(...points.map((p) => p[k]));
    return Math.hypot(span(0), span(1));
  }

  const near = (x: number, y: number) =>
    hash.get(Math.floor(y / SIDE) * 4096 + Math.floor(x / SIDE)) ?? [];

  const span = new Float32Array(count * 6);
  for (let t = 0; t < count; t++)
    for (let k = 0; k < 3; k++) {
      const [a, b, c] = [tris[t * 9 + k], tris[t * 9 + 3 + k], tris[t * 9 + 6 + k]];
      span[t * 6 + k] = Math.min(a, b, c) - 0.001;
      span[t * 6 + 3 + k] = Math.max(a, b, c) + 0.001;
    }

  function hit(a: number[], b: number[], t: number) {
    const w = t * 6;
    const [ax, ay, az] = a;
    const dx = b[0] - ax;
    const dy = b[1] - ay;
    const dz = b[2] - az;
    if (dx > 0 ? ax > span[w + 3] || b[0] < span[w] : ax < span[w] || b[0] > span[w + 3]) return;
    if (dy > 0 ? ay > span[w + 4] || b[1] < span[w + 1] : ay < span[w + 1] || b[1] > span[w + 4])
      return;
    if (dz > 0 ? az > span[w + 5] || b[2] < span[w + 2] : az < span[w + 2] || b[2] > span[w + 5])
      return;
    const o = t * 9;
    const ux = tris[o + 3] - tris[o];
    const uy = tris[o + 4] - tris[o + 1];
    const uz = tris[o + 5] - tris[o + 2];
    const vx = tris[o + 6] - tris[o];
    const vy = tris[o + 7] - tris[o + 1];
    const vz = tris[o + 8] - tris[o + 2];
    const px = dy * vz - dz * vy;
    const py = dz * vx - dx * vz;
    const pz = dx * vy - dy * vx;
    const det = ux * px + uy * py + uz * pz;
    if (Math.abs(det) < 1e-9) return;
    const sx = ax - tris[o];
    const sy = ay - tris[o + 1];
    const sz = az - tris[o + 2];
    const u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) return;
    const qx = sy * uz - sz * uy;
    const qy = sz * ux - sx * uz;
    const qz = sx * uy - sy * ux;
    const v = (dx * qx + dy * qy + dz * qz) / det;
    if (v < 0 || u + v > 1) return;
    const k = (vx * qx + vy * qy + vz * qz) / det;
    return k >= 0 && k <= 1 ? k : undefined;
  }

  function crowd(x: number, y: number, z: number, u: number, v: number, w: number) {
    const out: number[] = [];
    const seen = new Set<number[]>();
    for (const a of [x, u])
      for (const b of [y, v]) {
        const list = near(a, b);
        if (seen.has(list)) continue;
        seen.add(list);
        for (const t of list) {
          const o = t * 6;
          if (span[o] > u || span[o + 1] > v || span[o + 2] > w) continue;
          if (span[o + 3] < x || span[o + 4] < y || span[o + 5] < z) continue;
          out.push(t);
        }
      }
    return out;
  }

  function floorBelow(x: number, y: number, z: number, climb = 0.9) {
    const from = z + climb;
    let best = land(x, y);
    if (!(best <= from + 0.6)) best = -Infinity;
    for (const t of near(x, y)) {
      const w = t * 6;
      if (x < span[w] || x > span[w + 3] || y < span[w + 1] || y > span[w + 4]) continue;
      if (span[w + 2] > from || span[w + 5] <= best) continue;
      const k = hit([x, y, from], [x, y, from - 60], t);
      if (k !== undefined) best = Math.max(best, from - 60 * k);
    }
    return best;
  }

  const cellOf = (x: number, y: number) => Math.floor(y / step) * cols + Math.floor(x / step);
  const outlines = borders as unknown as Record<string, [number, number][]>;
  const own = (layers as unknown as Record<string, { layers: { id: string }[] }>)[id]?.layers ?? [];
  const whole = !own.length || own.some((layer) => !outlines[layer.id] && !outlines[id]);
  const rings = [id, ...own.map((layer) => layer.id)].map((key) => outlines[key]).filter(Boolean);
  const within = (ring: [number, number][], x: number, y: number) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[i];
      const [bx, by] = ring[j];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    return inside;
  };
  const played = (x: number, y: number) => whole || rings.some((ring) => within(ring, x, y));
  const fair = (x: number, y: number) =>
    !outlines[id] ||
    [-step, 0, step].every((dx) =>
      [-step, 0, step].every((dy) => within(outlines[id], x + dx, y + dy)),
    );
  const nodes: Node[] = [];
  const around = new Map<string, number[]>();
  for (const { mesh, spots } of solids.strips) {
    if (!isRoad(mesh.name)) continue;
    let before = -1;
    for (const { x, y, high: z, bored } of spots) {
      const inside = x > 0 && y > 0 && x < cols * step && y < rows * step;
      if (!inside || (z < land(x, y) - 0.6 && !bored) || !fair(x, y)) {
        before = -1;
        continue;
      }
      const me = nodes.length;
      nodes.push({ x, y, z, to: [] });
      if (before >= 0) {
        const long = Math.hypot(x - nodes[before].x, y - nodes[before].y);
        nodes[me].to.push([before, long]);
        nodes[before].to.push([me, long]);
      }
      before = me;
      const key = `${Math.floor(x / 4)},${Math.floor(y / 4)}`;
      around.set(key, [...(around.get(key) ?? []), me]);
    }
  }
  for (const [me, a] of nodes.entries())
    for (let r = -1; r <= 1; r++)
      for (let c = -1; c <= 1; c++)
        for (const other of around.get(`${Math.floor(a.x / 4) + c},${Math.floor(a.y / 4) + r}`) ??
          []) {
          const b = nodes[other];
          const long = Math.hypot(b.x - a.x, b.y - a.y);
          if (other !== me && long < 3 && Math.abs(b.z - a.z) < 0.6) a.to.push([other, long]);
        }
  function crop(speeds: Speeds, left: number, top: number, wide: number, tall: number): Speeds {
    const { at, tiers } = speeds;
    const main = (i: number) => (top + Math.floor(i / wide)) * cols + left + (i % wide);
    const part = Array.from({ length: wide * tall }, (_, i) => at[main(i)]);
    if (!tiers) return { step, cols: wide, rows: tall, at: Float32Array.from(part) };
    const cell: number[] = [];
    const lower = new Int32Array(wide * tall);
    const side = new Uint8Array(wide * tall);
    for (let i = 0; i < wide * tall; i++) {
      side[i] = tiers.side[main(i)];
      const below = tiers.lower[main(i)];
      if (!below) continue;
      lower[i] = wide * tall + cell.length;
      cell.push(i);
      part.push(at[below]);
    }
    return {
      step,
      cols: wide,
      rows: tall,
      at: Float32Array.from(part),
      tiers: { cell: Uint32Array.from(cell), lower, side },
    };
  }
  function passes(
    line: { x: number; y: number }[],
    k: number,
    a: { x: number; y: number },
    b: { x: number; y: number },
    x: number,
    y: number,
    z: number,
    foot: boolean,
    half: number,
  ) {
    const aside = (turn: number, first: { x: number; y: number }) => {
      let left = 4;
      let [px, py] = [x, y];
      let next = first;
      for (let i = turn < 0 ? k - 1 : k; ; i += turn) {
        const long = Math.hypot(next.x - px, next.y - py);
        if (long >= left)
          return { x: px + ((next.x - px) * left) / long, y: py + ((next.y - py) * left) / long };
        left -= long;
        [px, py] = [next.x, next.y];
        if (!line[i + turn]) return next;
        next = line[i + turn];
      }
    };
    const [from, to] = [aside(-1, a), aside(1, b)];
    const high = floorBelow(from.x, from.y, z, 1.35);
    return !!fits(
      { ...from, z: high, to: [] },
      { ...to, z, to: [] },
      half - (foot ? 0 : 0.2),
      13,
      foot,
      2,
      2,
    );
  }
  const clear = (x: number, y: number, z: number, half: number, foot: boolean) => {
    const track = half * 0.57;
    for (const [dx, dy] of foot
      ? []
      : [
          [-track, -track],
          [track, -track],
          [-track, track],
          [track, track],
        ])
      if (Math.abs(floorBelow(x + dx, y + dy, z, 0.8) - z) > 0.8) return false;
    const [low, high] = foot ? [1.45, 1.45] : [0.65, 1.5];
    const close = crowd(x - half, y - half, z + low, x + half, y + half, z + high).filter(
      (t) => !names[owner[t]].soft && !(foot && names[owner[t]].post),
    );
    if (!close.length) return true;
    for (let k = 0; k < 24; k++) {
      const [dx, dy] = [Math.cos((k * Math.PI) / 12) * half, Math.sin((k * Math.PI) / 12) * half];
      for (const up of foot ? [1.45] : [0.65, 0.75, 1.5])
        for (const t of close)
          if (hit([x, y, z + up], [x + dx, y + dy, z + up], t) !== undefined) return false;
    }
    return true;
  };
  function spots(p: Spot, half: number, foot: boolean): Spot[] | undefined {
    const wide = 1 + half;
    if (!crowd(p.x - wide, p.y - wide, p.z - 1, p.x + wide, p.y + wide, p.z + 2.5).length) return;
    const all = Array.from({ length: 16 }, (_, k) => {
      const [x, y] = [p.x + ((k % 4) - 1.5) * 0.5, p.y + (Math.floor(k / 4) - 1.5) * 0.5];
      const z = floorBelow(x, y, p.z, foot ? 1.35 : 0.9);
      return Math.abs(z - p.z) < 1.4 && clear(x, y, z, half, foot) ? { x, y, z } : undefined;
    });
    let best: number[] = [];
    const seen = new Set<number>();
    for (let start = 0; start < 16; start++) {
      if (!all[start] || seen.has(start)) continue;
      const part = [start];
      seen.add(start);
      for (const k of part)
        for (const n of [k % 4 ? k - 1 : -1, k % 4 < 3 ? k + 1 : -1, k - 4, k + 4])
          if (n >= 0 && n < 16 && all[n] && !seen.has(n)) {
            seen.add(n);
            part.push(n);
          }
      if (part.length > best.length) best = part;
    }
    return best.map((k) => all[k]!);
  }
  function linked(from: Spot[], to: Spot[], half: number, foot: boolean) {
    const size = 0.5;
    const climb = foot ? 1.35 : 0.62;
    const goal = new Map(to.map((p) => [`${p.x},${p.y}`, p.z]));
    const seen = new Set(from.map(({ x, y }) => `${x},${y}`));
    const list = [...from];
    const [first] = from;
    for (const { x, y, z } of list) {
      const end = goal.get(`${x},${y}`);
      if (end !== undefined && Math.abs(end - z) < 1) return true;
      for (const [dx, dy] of [
        [size, 0],
        [-size, 0],
        [0, size],
        [0, -size],
      ]) {
        const [u, v] = [x + dx, y + dy];
        const key = `${u},${v}`;
        if (seen.has(key) || Math.hypot(u - first.x, v - first.y) > 5) continue;
        const floor = floorBelow(u, v, z, climb);
        if (Math.abs(floor - z) > climb) continue;
        seen.add(key);
        if (goal.has(key) || clear(u, v, floor, half, foot)) list.push({ x: u, y: v, z: floor });
      }
    }
    return false;
  }
  function fits(
    a: Node,
    b: Node,
    half: number,
    limit: number,
    foot = false,
    reach = 2,
    loose = 0,
  ): Spot[] | undefined {
    const size = 0.5;
    const wide = 600;
    const key = (c: number, r: number) => (r + wide / 2) * wide + c + wide / 2;
    const best = new Map([[key(0, 0), 0]]);
    const from = new Map<number, { spot: Spot; before: number }>();
    const path = (k: number) => {
      const out: Spot[] = [];
      for (let step = from.get(k); step; step = from.get(step.before)) out.push(step.spot);
      return out.reverse();
    };
    const shut = new Set<number>();
    const line: { c: number; r: number; z: number; gone: number }[][] = [];
    const push = (c: number, r: number, z: number, gone: number) => {
      const whole = gone + Math.hypot(b.x - a.x - c * size, b.y - a.y - r * size);
      if (whole <= limit) (line[Math.floor(whole)] ??= []).push({ c, r, z, gone });
    };
    push(0, 0, a.z, 0);
    for (let r = -loose; r <= loose; r++)
      for (let c = -loose; c <= loose; c++) {
        const [x, y] = [a.x + c * size, a.y + r * size];
        const z = floorBelow(x, y, a.z, foot ? 1.35 : 0.9);
        if ((!r && !c) || Math.abs(z - a.z) > 1.35 || !clear(x, y, z, half, foot)) continue;
        best.set(key(c, r), Math.hypot(c, r) * size);
        push(c, r, z, Math.hypot(c, r) * size);
      }
    for (let rank = 0; rank < line.length; rank++)
      while (line[rank]?.length) {
        const { c, r, z, gone } = line[rank].pop()!;
        if (Math.hypot(b.x - a.x - c * size, b.y - a.y - r * size) < reach) return path(key(c, r));
        if (best.get(key(c, r))! < gone) continue;
        for (const [dc, dr] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
        ]) {
          const [nc, nr] = [c + dc, r + dr];
          const k = key(nc, nr);
          const next = gone + Math.hypot(dc, dr) * size;
          if (shut.has(k) || (best.get(k) ?? Infinity) <= next) continue;
          const [x, y] = [a.x + nc * size, a.y + nr * size];
          const floor = floorBelow(x, y, z, foot ? 1.35 : 0.62);
          if (Math.abs(floor - z) > (foot ? 1.35 : 0.62)) continue;
          if (!best.has(k) && !clear(x, y, floor, half, foot)) {
            shut.add(k);
            continue;
          }
          best.set(k, next);
          if (k !== key(0, 0)) from.set(k, { spot: { x, y, z: floor }, before: key(c, r) });
          push(nc, nr, floor, next);
        }
      }
    return undefined;
  }
  const struck = (from: Spot, to: Spot, foot: boolean) => {
    const long = Math.hypot(to.x - from.x, to.y - from.y);
    const [dx, dy] = [(to.x - from.x) / long, (to.y - from.y) / long];
    const tall = foot ? 1.45 : 0.75;
    const fence = kind[cellOf(to.x, to.y)] & FENCE;
    const list = crowd(
      Math.min(from.x, to.x) - 1.8,
      Math.min(from.y, to.y) - 1.8,
      Math.min(from.z, to.z) + tall,
      Math.max(from.x, to.x) + 1.8,
      Math.max(from.y, to.y) + 1.8,
      Math.max(from.z, to.z) + tall,
    );
    if (!list.length) return;
    const first = (shift: number) => {
      for (const side of foot ? [shift] : [shift - 0.9, shift, shift + 0.9])
        for (const t of list) {
          const what = names[owner[t]];
          if ((foot && (what.post || what.soft)) || (fence && what.soft)) continue;
          const a = [from.x - dy * side, from.y + dx * side, from.z + tall];
          const b = [to.x - dy * side, to.y + dx * side, to.z + tall];
          if (hit(a, b, t) !== undefined) return what.name;
        }
    };
    const name = first(0);
    return name && [-0.9, -0.45, 0.45, 0.9].every((shift) => first(shift)) ? name : undefined;
  };

  type Bad = (what: string, name: string, at: Spot, before: Spot) => void;
  const standing = (x: number, y: number, deck: boolean) => {
    const low = floorBelow(x, y, land(x, y));
    return Number.isFinite(low) && !deck ? low : floorBelow(x, y, land(x, y) + 60);
  };
  function walk(line: { x: number; y: number }[], who: string, bad: Bad) {
    const mover = movers[who];
    const foot = who === "пешком";
    const [first] = line;
    const deck = (kind[cellOf(first.x, first.y)] & BRIDGE) !== 0;
    let last: Spot = { ...first, z: standing(first.x, first.y, deck) };
    let metres = 0;
    for (let k = 1; k < line.length; k++) {
      const [a, b] = [line[k - 1], line[k]];
      const long = Math.hypot(b.x - a.x, b.y - a.y);
      const parts = Math.ceil(long / 0.5);
      metres += long;
      for (let j = 1; j <= parts; j++) {
        const x = a.x + ((b.x - a.x) * j) / parts;
        const y = a.y + ((b.y - a.y) * j) / parts;
        const z = floorBelow(x, y, last.z, foot ? 1.35 : 0.9);
        if (!Number.isFinite(z)) {
          bad("нет опоры", "", { x, y, z: NaN }, last);
          last = { x, y, z: floorBelow(x, y, land(x, y) + 60) };
          continue;
        }
        const now = { x, y, z };
        const i = cellOf(x, y);
        if (
          solids.sea !== undefined &&
          z < solids.sea - 1.6 &&
          !ground.depth[i] &&
          !(kind[i] & BRIDGE)
        )
          bad("под водой", "", now, last);
        const name = struck(last, now, foot);
        if (name && !passes(line, k, a, b, x, y, z, foot, mover.clearance ?? 0.3))
          bad("сквозь", name, now, last);
        last = now;
      }
    }
    return metres;
  }

  function ways(speeds: Speeds, starts: number, goals: number, seed: number) {
    let state = seed;
    const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
    const pick = () => {
      for (let k = 0; k < 1e6; k++) {
        const i = Math.floor(random() * cols * rows);
        if (speeds.at[i])
          return { x: ((i % cols) + 0.5) * step, y: (Math.floor(i / cols) + 0.5) * step };
      }
      throw new Error("пусто");
    };
    const out: { x: number; y: number }[][] = [];
    for (let s = 0; s < starts; s++) {
      const field = timeField(speeds, pick())!;
      for (let g = 0; g < goals; g++) {
        const route = trace(field, pick());
        if (route) out.push(route.points);
      }
    }
    return out;
  }

  function drives(
    who: string,
    speeds: Speeds,
    torn: (a: Node, b: Node, metres: number | undefined, path: Spot[]) => void,
  ) {
    const mover = movers[who];
    const half = mover.clearance! + 0.1;
    const sums = { driven: 0, barred: 0, cut: 0 };
    const pockets = new Map<string, Spot[] | null>();
    const exit = (p: Node) => {
      const i = cellOf(p.x, p.y);
      if (speeds.at[i] || kind[i] & BRIDGE || (gap[i] & GAP) < mover.clearance! * 10) return;
      const key = `${Math.floor(p.x / 20)},${Math.floor(p.y / 20)}`;
      if (!pockets.has(key)) {
        const open = nearestOpen(speeds, p, 60);
        const n = open !== undefined && speeds.at[open] ? open : undefined;
        const cell = n === undefined || n < cols * rows ? n : speeds.tiers!.cell[n - cols * rows];
        const out = cell !== undefined && {
          x: ((cell % cols) + 0.5) * step,
          y: (Math.floor(cell / cols) + 0.5) * step,
          z: p.z,
          to: [],
        };
        pockets.set(key, (out && fits(p, out, half, 90, false, 0.6)) || null);
      }
      return pockets.get(key);
    };
    const sunk = (p: Node) => solids.sea !== undefined && p.z < solids.sea - mover.fordingDepth!;
    const judged = new Map<string, number>();
    const covered = new Uint8Array(nodes.length);
    for (let start = 0; start < nodes.length; start++) {
      if (covered[start]) continue;
      const far = new Map([[start, 0]]);
      const list = [start];
      const ends: number[] = [];
      for (const i of list) {
        const gone = far.get(i)!;
        if (gone < 20) covered[i] = 1;
        if (gone > REACH) {
          ends.push(i);
          continue;
        }
        for (const [next, long] of nodes[i].to)
          if (!far.has(next)) {
            far.set(next, gone + long);
            list.push(next);
          }
      }
      if (!ends.length) continue;
      const a = nodes[start];
      const left = Math.max(0, Math.floor((a.x - VIEW) / step));
      const top = Math.max(0, Math.floor((a.y - VIEW) / step));
      const wide = Math.min(cols, Math.ceil((a.x + VIEW) / step)) - left;
      const tall = Math.min(rows, Math.ceil((a.y + VIEW) / step)) - top;
      const local = (p: { x: number; y: number }) => ({
        x: p.x - left * step,
        y: p.y - top * step,
      });
      const part = crop(speeds, left, top, wide, tall);
      const onTier = <T>(p: Node, run: () => T) => {
        const i = Math.floor(local(p).y / step) * wide + Math.floor(local(p).x / step);
        const deck = part.at[i];
        if (part.tiers?.side[i] === DECK && p.z < land(p.x, p.y) + 1.5) part.at[i] = 0;
        const out = run();
        part.at[i] = deck;
        return out;
      };
      const field = onTier(a, () => timeField(part, local(a)));
      for (const end of ends) {
        const b = nodes[end];
        if (sunk(a) || sunk(b)) {
          sums.cut++;
          continue;
        }
        const shut = [a, b].map(exit).filter((way) => way !== undefined);
        if (shut.length) {
          const way = shut.find((found) => found);
          if (way) torn(a, b, undefined, way);
          else sums.cut++;
          continue;
        }
        sums.driven++;
        const route = field && onTier(b, () => trace(field, local(b)));
        if (route && route.metres <= far.get(end)! * 1.5 + 10) continue;
        const spot = `${Math.floor(a.x / 20)},${Math.floor(a.y / 20)}`;
        if ((judged.get(spot) ?? 0) > 2) continue;
        judged.set(spot, (judged.get(spot) ?? 0) + 1);
        const path = fits(a, b, half, far.get(end)! * 1.25 + 5);
        if (path) torn(a, b, route?.metres, path);
        else sums.barred++;
      }
    }
    return sums;
  }
  return {
    land,
    solids,
    names,
    owner,
    hit,
    floorBelow,
    standing,
    cellOf,
    played,
    near,
    struck,
    spots,
    linked,
    walk,
    ways,
    drives,
  };
}
