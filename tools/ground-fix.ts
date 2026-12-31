import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import borders from "../src/data/borders.json" with { type: "json" };
import { reachable, timeField, type Speeds } from "../src/map/field.ts";
import { decodeGround, encodeGround, FENCE, GAP, WALL } from "../src/map/ground.ts";
import { groundSpeeds } from "../src/map/pace.ts";
import { createJudge, folderOf, movers, type Spot } from "./judge.ts";

const ROUNDS = 3;
const GENTLE = 8;
const ISLAND = 4000;
const NEED: Record<string, number> = { грузовик: 14, танк: 19 };
const NARROWER: Record<string, number> = { грузовик: 10, танк: 18 };

const [solidsDir, reliefs, grids, id] = process.argv.slice(2);
if (!id) {
  console.log(
    "usage: node tools/ground-fix.ts <solids folder> <relief folder> <grid folder> <map>",
  );
  process.exit(1);
}
const file = new URL(`${id}-ground.bin`, folderOf(grids));
const ground = decodeGround(new Uint8Array(gunzipSync(readFileSync(file))).buffer)!;
const { cols, rows, step } = ground;
const size = cols * rows;
const judge = createJudge(id, solidsDir, reliefs, ground);
const lower = new Map([...(ground.under?.cell ?? [])].map((cell, k) => [cell, size + k]));
const cellOf = (node: number) => (node < size ? node : ground.under!.cell[node - size]);
const layer = (node: number) =>
  node < size ? { on: ground, i: node } : { on: ground.under!, i: node - size };
const centre = (node: number) => {
  const cell = cellOf(node);
  return { x: ((cell % cols) + 0.5) * step, y: (Math.floor(cell / cols) + 0.5) * step };
};
const nodeAt = ({ x, y, z }: Spot) => {
  const cell = judge.cellOf(x, y);
  const low = lower.get(cell);
  return low !== undefined && z < judge.land(x, y) + 1.5 ? low : cell;
};
const width = (node: number) => {
  const { on, i } = layer(node);
  return on.gap[i] & GAP;
};
const held = new Map<string, Set<number>>(Object.keys(movers).map((who) => [who, new Set()]));

function shut(node: number, who: string, speeds: Speeds) {
  const { on, i } = layer(node);
  if (who === "пешком") on.kind[i] |= WALL;
  else {
    on.gap[i] = (on.gap[i] & ~GAP) | Math.min(on.gap[i] & GAP, NARROWER[who]);
    on.kind[i] &= ~FENCE;
  }
  speeds.at[node] = 0;
}
function open(path: Spot[], who: string, speeds: Speeds) {
  let changed = 0;
  const lift = (node: number) => {
    held.get(who)!.add(node);
    if (speeds.at[node]) return;
    const { on, i } = layer(node);
    on.gap[i] = (on.gap[i] & ~GAP) | Math.max(on.gap[i] & GAP, NEED[who]);
    on.slope[i] = Math.min(on.slope[i], GENTLE);
    speeds.at[node] = 1;
    changed++;
  };
  for (const [k, spot] of path.entries()) {
    lift(nodeAt(spot));
    if (!k) continue;
    const before = path[k - 1];
    if (Math.floor(before.x / step) === Math.floor(spot.x / step)) continue;
    if (Math.floor(before.y / step) === Math.floor(spot.y / step)) continue;
    const sides = [
      { ...spot, y: before.y },
      { ...spot, x: before.x },
    ].map(nodeAt);
    if (!sides.some((node) => speeds.at[node]))
      lift(width(sides[0]) > width(sides[1]) ? sides[0] : sides[1]);
  }
  return changed;
}

function links(who: string, speeds: Speeds) {
  const foot = who === "пешком";
  const half = foot ? 0.3 : movers[who].clearance! - 0.2;
  const kept = held.get(who)!;
  const high = new Float32Array(speeds.at.length).fill(NaN);
  const seen = new Uint8Array(speeds.at.length);
  const climb = (z: number, a: { x: number; y: number }, b: { x: number; y: number }) => {
    for (let k = 1; k <= 4; k++) {
      const [x, y] = [a.x + ((b.x - a.x) * k) / 4, a.y + ((b.y - a.y) * k) / 4];
      const next = judge.floorBelow(x, y, z, foot ? 1.35 : 0.9);
      z = Number.isFinite(next) ? next : judge.land(x, y);
    }
    return z;
  };
  const settle = (node: number, before: number) => {
    const p = centre(node);
    seen[node] = 1;
    high[node] =
      before < 0 ? judge.standing(p.x, p.y, false) : climb(high[before], centre(before), p);
  };
  const island = (start: number) => {
    const from = new Map([[start, -1]]);
    for (const node of from.keys()) {
      const cell = cellOf(node);
      const c = cell % cols;
      for (const beside of [
        cell - cols,
        c ? cell - 1 : -1,
        c + 1 < cols ? cell + 1 : -1,
        cell + cols,
      ]) {
        if (beside < 0 || beside >= size) continue;
        for (const next of reachable(speeds, node, beside))
          if (!from.has(next)) from.set(next, node);
      }
      if (from.size > ISLAND) return;
    }
    return from;
  };
  let changed = 0;
  for (let start = 0; start < size; start++) {
    if (!speeds.at[start] || seen[start]) continue;
    const small = island(start);
    if (small) {
      for (const [node, before] of small) if (!seen[node]) settle(node, before);
      if (Number.isNaN(high[start])) high[start] = 0;
      continue;
    }
    const { from, seconds } = timeField(speeds, centre(start))!;
    for (let node = 0; node < seconds.length; node++) {
      const chain: number[] = [];
      let i = node;
      while (Number.isFinite(seconds[i]) && !seen[i]) {
        chain.push(i);
        if (from[i] < 0) break;
        i = from[i];
      }
      for (const next of chain.reverse()) settle(next, from[next]);
    }
    if (Number.isNaN(high[start])) high[start] = 0;
  }
  const all = ({ x, y, z }: Spot) =>
    Array.from({ length: 16 }, (_, k) => {
      const [u, v] = [x + ((k % 4) - 1.5) / 2, y + (Math.floor(k / 4) - 1.5) / 2];
      return { x: u, y: v, z: judge.floorBelow(u, v, z, foot ? 1.35 : 0.9) };
    });
  const known = new Map<number, Spot[] | undefined>();
  const spots = (node: number) => {
    if (!known.has(node))
      known.set(node, judge.spots({ ...centre(node), z: high[node] }, half, foot));
    return known.get(node);
  };
  const blocked = (node: number, next: number) => {
    const [a, b] = [centre(node), centre(next)];
    if (!judge.near(a.x, a.y).length && !judge.near(b.x, b.y).length) return false;
    let last = { ...a, z: high[node] };
    for (let k = 1; k <= 4; k++) {
      const [x, y] = [a.x + ((b.x - a.x) * k) / 4, a.y + ((b.y - a.y) * k) / 4];
      const now = { x, y, z: judge.floorBelow(x, y, last.z, foot ? 1.35 : 0.9) };
      if (!Number.isFinite(now.z)) return false;
      if (judge.struck(last, now, foot)) return true;
      last = now;
    }
    return false;
  };
  for (let node = 0; node < speeds.at.length; node++) {
    if (node % cols === 0) known.clear();
    const cell = cellOf(node);
    for (const beside of [cell + 1, cell + cols]) {
      if (!speeds.at[node]) break;
      if (beside >= size || (beside === cell + 1 && !(beside % cols))) continue;
      for (const next of reachable(speeds, node, beside)) {
        if (!blocked(node, next)) continue;
        const [a, b] = [spots(node), spots(next)];
        if (!a && !b) continue;
        const from = a ?? all({ ...centre(node), z: high[node] });
        const to = b ?? all({ ...centre(next), z: high[next] });
        if (from.length && to.length && judge.linked(from, to, half, foot)) continue;
        let out = !from.length ? node : !to.length ? next : width(node) < width(next) ? node : next;
        if (kept.has(out)) out = out === node ? next : node;
        if (kept.has(out)) continue;
        shut(out, who, speeds);
        changed++;
        if (out === node) break;
      }
    }
  }
  return changed;
}

const border = (borders as unknown as Record<string, [number, number][]>)[id] ?? [];
for (let round = 1; round <= ROUNDS; round++) {
  const sums: string[] = [];
  let changed = 0;
  for (const [who, mover] of Object.entries(movers)) {
    let speeds = groundSpeeds(ground, [], mover);
    const closed = round === 1 ? links(who, speeds) : 0;
    speeds = groundSpeeds(ground, border, mover);
    let missed = 0;
    for (const line of judge.ways(speeds, 6, 40, 1000 * round + 11))
      judge.walk(line, who, (what, _, at, before) => {
        if (what !== "сквозь") return;
        const [a, b] = [nodeAt(before), nodeAt(at)];
        const out = width(a) < width(b) ? a : b;
        const node = held.get(who)!.has(out) ? (out === a ? b : a) : out;
        if (held.get(who)!.has(node) || !speeds.at[node]) return;
        shut(node, who, speeds);
        missed++;
      });
    let opened = 0;
    if (who !== "пешком") {
      speeds = groundSpeeds(ground, border, mover);
      judge.drives(who, speeds, (_a, _b, _metres, path) => {
        opened += open(path, who, speeds);
      });
    }
    changed += missed + opened + (round > 1 ? 0 : 1);
    sums.push(`${who} закрыто ${closed}+${missed}, открыто ${opened}`);
  }
  console.log(`${id}, проход ${round}: ${sums.join("; ")}`);
  if (!changed) break;
}
writeFileSync(file, gzipSync(encodeGround(ground), { level: 9 }));
