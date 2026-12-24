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
  flight: [number, number][];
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
  y: (v: number) => number;
  ticks: number[];
  top: number;
};

const GROUND = 0.65;
const TOP = 0.94;

export function heightAxis(p: Pick<Profile, "lo" | "hi" | "peak" | "tall">, px: number): Axis {
  const { lo, hi } = p;
  const count = (h: number) => Math.max(2, Math.floor(h / 45));
  if (!p.tall || !p.peak) {
    return {
      y: (v) => (v - lo) / (hi - lo),
      ticks: ticks(lo, hi, count(px)),
      top: 1,
    };
  }
  return {
    y: (v) => ((v - lo) * GROUND) / (hi - lo),
    ticks: ticks(lo, hi, count(px * GROUND)),
    top: TOP,
  };
}

type Pt = [number, number];

const BEND = 0.65;

const chord = (pts: Pt[]) => {
  const [x0, v0] = pts[0];
  const [x1, v1] = pts[pts.length - 1];
  return (x: number) => (x1 === x0 ? v0 : v0 + ((v1 - v0) * (x - x0)) / (x1 - x0));
};

export function squeeze(flight: Pt[], py: (v: number) => number, top: number, bend = BEND) {
  const g = py(0) - py(1);
  const on = chord(flight);
  const peak = Math.max(0, ...flight.map(([x, v]) => v - on(x)));
  let room = Infinity;
  for (const [x, v] of flight) {
    const u = v - on(x);
    if (u > 0) room = Math.min(room, Math.max(0, py(on(x)) - top) / (u / peak) ** bend);
  }
  const lift = (u: number) => (u > 0 ? Math.min(g * u, room * (u / peak) ** bend) : g * u);
  return (pts: Pt[], floor?: number[]) => {
    const c = chord(pts);
    return pts.map(([x, v], i) => {
      const y = py(c(x)) - lift(v - c(x));
      const f = floor?.[i];
      return f !== undefined && v > f ? Math.min(y, py(f) - 1.5) : y;
    });
  };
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

const BUMP = 3;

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
  const flight = xs.flatMap((x, i): [number, number][] =>
    shell[i] === null ? [] : [[x, shell[i] as number]],
  );
  if (air && hit === null && flight.length && flight[flight.length - 1][0] < dist)
    flight.push([dist, targetZ]);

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
      if (ground[i] < gunZ + ((targetZ - gunZ) * x) / dist + BUMP) return;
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
    flight,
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
