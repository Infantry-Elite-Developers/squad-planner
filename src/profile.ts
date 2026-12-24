import { arc, blocked, type Fall, type Solution, type Weapon } from "./ballistics.ts";
import type { Point } from "./map/coords.ts";

export type ProfileInput = {
  w: Weapon;
  s: Solution;
  gun: Point;
  target: Point;
  z: (p: Point) => number;
  cloud?: Fall[];
};

export type Profile = {
  dist: number;
  end: number;
  step: number;
  ground: number[];
  shell: (number | null)[];
  lo: number;
  hi: number;
  tall: boolean;
  gunZ: number;
  targetZ: number;
  peak: { x: number; z: number } | null;
  crest: { x: number; z: number } | null;
  gap: { x: number; ground: number; shell: number } | null;
  hit: number | null;
  land: [number, number] | null;
  over: [number, number] | null;
  short: [number, number] | null;
  point: (x: number) => Point;
};

const STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500];

export function ticks(lo: number, hi: number, n = 5) {
  const step = STEPS.find((s) => (hi - lo) / s <= n) ?? STEPS[STEPS.length - 1];
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(v);
  return out;
}

export type Axis = {
  y: (v: number, up?: boolean) => number;
  ticks: number[];
  split: number | null;
};

const GROUND = 0.6;
const TOP = 0.94;
const BREAK = 8;
const APART = 28;

export function heightAxis(p: Pick<Profile, "lo" | "hi" | "peak" | "tall">, px: number): Axis {
  const { lo, hi, peak } = p;
  const count = (h: number) => Math.max(2, Math.floor(h / 45));
  if (!p.tall || !peak) {
    return { y: (v) => (v - lo) / (hi - lo), ticks: ticks(lo, hi, count(px)), split: null };
  }
  const base = GROUND + BREAK / Math.max(1, px);
  const sky = (TOP - base) / (peak.z - hi);
  const y = (v: number, up = false) =>
    v > hi || (up && v === hi) ? base + (v - hi) * sky : ((v - lo) * GROUND) / (hi - lo);
  const marks = ticks(lo, hi, count(px * GROUND));
  let last = marks.length ? y(marks[marks.length - 1]) * px : -Infinity;
  for (const v of ticks(hi, peak.z, count(px * (TOP - base)) + 2)) {
    if (v <= hi || y(v) * px - last < APART) continue;
    marks.push(v);
    last = y(v) * px;
  }
  return { y, ticks: marks, split: hi };
}

export function trace(
  xs: number[],
  vs: number[],
  split: number | null,
): [number, number, boolean][][] {
  const side = (v: number) => split !== null && v > split;
  const pieces: [number, number, boolean][][] = [];
  let cur: [number, number, boolean][] = [];
  xs.forEach((x, i) => {
    const v = vs[i];
    if (i && split !== null && side(v) !== side(vs[i - 1])) {
      const x0 = xs[i - 1];
      const v0 = vs[i - 1];
      const xc = x0 + ((x - x0) * (split - v0)) / (v - v0);
      cur.push([xc, split, side(v0)]);
      pieces.push(cur);
      cur = [[xc, split, side(v)]];
    }
    cur.push([x, v, side(v)]);
  });
  if (cur.length) pieces.push(cur);
  return pieces;
}

export type Box = { x: number; y: number; w: number; h: number };

export function spread(boxes: Box[], pad = 2): number[] {
  const placed: Box[] = [];
  return boxes.map((b) => {
    let y = b.y;
    for (let moved = true; moved;) {
      moved = false;
      for (const q of placed) {
        const up = q.y - b.h - pad;
        if (b.x < q.x + q.w && q.x < b.x + b.w && up < y && y < q.y + q.h + pad) {
          y = up;
          moved = true;
        }
      }
    }
    placed.push({ ...b, y });
    return y;
  });
}

const range = (xs: number[]): [number, number] | null =>
  xs.length ? [Math.floor(Math.min(...xs)), Math.ceil(Math.max(...xs))] : null;

export function profile({ w, s, gun, target, z, cloud = [] }: ProfileInput): Profile {
  const dist = Math.max(1, Math.hypot(target.x - gun.x, target.y - gun.y));
  const ux = (target.x - gun.x) / dist;
  const uy = (target.y - gun.y) / dist;
  const point = (x: number): Point => ({ x: gun.x + ux * x, y: gun.y + uy * x });
  const along = (p: Point) => (p.x - gun.x) * ux + (p.y - gun.y) * uy;
  const gunZ = z(gun);
  const targetZ = z(target);

  const land = range(cloud.filter((p) => p.ok && !p.over).map(along));
  const over = range(cloud.filter((p) => p.over).map(along));
  const short = range(cloud.filter((p) => !p.ok).map(along));

  const end = Math.max(dist + Math.max(100, 0.15 * dist), over ? over[1] + 20 : 0);
  const n = Math.ceil(end / Math.max(1, end / 600));
  const step = end / n;
  const xs = Array.from({ length: n + 1 }, (_, i) => i * step);
  const ground = xs.map((x) => z(point(x)));

  const air = isNaN(s.angle) ? null : arc(w, s, gunZ);
  const k = Math.floor(dist / step);
  const idx = air ? blocked(xs.slice(0, k + 1).map(air), ground.slice(0, k + 1)) : -1;
  const hit = idx > 0 ? xs[idx] : null;
  const stop = hit ?? dist;
  const shell = xs.map((x) => (air && x <= stop ? air(x) : null));

  let peak: Profile["peak"] = null;
  shell.forEach((v, i) => {
    if (v !== null && (!peak || v > peak.z)) peak = { x: xs[i], z: v };
  });

  const top = Math.max(...ground);
  const bottom = Math.min(...ground);
  const span = Math.max(20, top - bottom);
  const lo = bottom - 0.12 * span;
  const high = peak as Profile["peak"];
  const tall = !!high && high.z - top > 1.5 * span;
  const hi = tall ? top + Math.max(0.25 * span, 25) : Math.max(top, high?.z ?? top) + 0.12 * span;

  let crest: Profile["crest"] = null;
  xs.forEach((x, i) => {
    if (x < 0.05 * dist || x > 0.95 * dist) return;
    if (!crest || ground[i] > crest.z) crest = { x, z: ground[i] };
  });
  const ridge = crest as Profile["crest"];
  if (ridge && ridge.z <= Math.max(gunZ, targetZ) + 2) crest = null;

  let gap: Profile["gap"] = null;
  if (air && hit === null) {
    xs.forEach((x, i) => {
      const v = shell[i];
      if (v === null || x < 10 || x > dist - 10) return;
      if (ground[i] <= gunZ + ((targetZ - gunZ) * x) / dist) return;
      if (!gap || v - ground[i] < gap.shell - gap.ground) gap = { x, ground: ground[i], shell: v };
    });
    const low = gap as Profile["gap"];
    if (low && low.shell - low.ground >= 25) gap = null;
  }

  return {
    dist,
    end,
    step,
    ground,
    shell,
    lo,
    hi,
    tall,
    gunZ,
    targetZ,
    peak: high,
    crest,
    gap,
    hit,
    land,
    over,
    short,
    point,
  };
}
