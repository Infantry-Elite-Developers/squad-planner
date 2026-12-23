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
  clipped: boolean;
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
  const clipped = !!high && high.z - top > 1.5 * span;
  const hi = clipped ? top + 0.8 * span : Math.max(top, high?.z ?? top) + 0.12 * span;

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
    clipped,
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
