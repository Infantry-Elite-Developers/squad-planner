import type { Point } from "./coords.ts";
import type { Route } from "./navigation.ts";

export type Speeds = { step: number; cols: number; rows: number; at: Float32Array };
export type Field = {
  speeds: Speeds;
  origin: number;
  seconds: Float32Array;
  from: Int32Array;
};

const BUCKET = 0.05;
const NEAR = 48;
const APART = 60;
const APART_SHARE = 0.05;
const OWN_WAY = 0.15;
const STRAIGHT = 1.02;
const MOVES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
  [2, 1],
  [2, -1],
  [-2, 1],
  [-2, -1],
  [1, 2],
  [1, -2],
  [-1, 2],
  [-1, -2],
].map(([dx, dy]) => {
  const knight = Math.abs(dx) + Math.abs(dy) === 3;
  const sides = knight
    ? Math.abs(dx) === 2
      ? [
          [dx / 2, 0],
          [dx / 2, dy],
        ]
      : [
          [0, dy / 2],
          [dx, dy / 2],
        ]
    : dx && dy
      ? [
          [dx, 0],
          [0, dy],
        ]
      : [];
  return { dx, dy, sides, length: Math.hypot(dx, dy) };
});

const cellAt = ({ step, cols, rows }: Speeds, { x, y }: Point) => {
  const c = Math.floor(x / step);
  const r = Math.floor(y / step);
  return c >= 0 && r >= 0 && c < cols && r < rows ? r * cols + c : undefined;
};
const centre = ({ step, cols }: Speeds, i: number): Point => ({
  x: ((i % cols) + 0.5) * step,
  y: (Math.floor(i / cols) + 0.5) * step,
});

export function nearestOpen(speeds: Speeds, p: Point, metres = NEAR): number | undefined {
  const own = cellAt(speeds, p);
  if (own === undefined || speeds.at[own]) return own;
  const { step, cols, rows, at } = speeds;
  const reach = Math.ceil(metres / step);
  const col = own % cols;
  const row = Math.floor(own / cols);
  let best: number | undefined;
  let distance = metres;
  for (let r = Math.max(0, row - reach); r <= Math.min(rows - 1, row + reach); r++)
    for (let c = Math.max(0, col - reach); c <= Math.min(cols - 1, col + reach); c++) {
      if (!at[r * cols + c]) continue;
      const d = Math.hypot((c + 0.5) * step - p.x, (r + 0.5) * step - p.y);
      if (d <= distance) [best, distance] = [r * cols + c, d];
    }
  return best;
}

export function timeField(speeds: Speeds, p: Point): Field | null {
  const origin = nearestOpen(speeds, p);
  if (origin === undefined) return null;
  const { step, cols, rows, at } = speeds;
  const seconds = new Float32Array(cols * rows).fill(Infinity);
  const from = new Int32Array(cols * rows).fill(-1);
  const done = new Uint8Array(cols * rows);
  const buckets: (number[] | undefined)[] = [[origin]];
  const moves = MOVES.map(({ dx, dy, sides, length }) => ({
    dx,
    dy,
    shift: dy * cols + dx,
    side: sides.length ? sides[0][1] * cols + sides[0][0] : 0,
    other: sides.length ? sides[1][1] * cols + sides[1][0] : 0,
    half: (length * step) / 2,
  }));
  seconds[origin] = 0;
  for (let b = 0; b < buckets.length; b++) {
    const bucket = buckets[b];
    if (!bucket) continue;
    for (let head = 0; head < bucket.length; head++) {
      const i = bucket[head];
      if (done[i]) continue;
      done[i] = 1;
      const now = seconds[i];
      const slow = 1 / at[i];
      const col = i % cols;
      const row = (i - col) / cols;
      for (const { dx, dy, shift, side, other, half } of moves) {
        const c = col + dx;
        const r = row + dy;
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        const next = i + shift;
        if (done[next] || !at[next] || (side && (!at[i + side] || !at[i + other]))) continue;
        const time = Math.fround(now + half * (slow + 1 / at[next]));
        if (time >= seconds[next]) continue;
        seconds[next] = time;
        from[next] = i;
        const slot = Math.max(b, Math.floor(time / BUCKET));
        (buckets[slot] ??= []).push(next);
      }
    }
    buckets[b] = undefined;
  }
  return { speeds, origin, seconds, from };
}

export function secondsAt(field: Field, p: Point): number | null {
  const i = nearestOpen(field.speeds, p);
  return i !== undefined && Number.isFinite(field.seconds[i]) ? field.seconds[i] : null;
}

function straight(speeds: Speeds, a: Point, b: Point) {
  const metres = Math.hypot(b.x - a.x, b.y - a.y);
  const parts = Math.max(1, Math.ceil(metres / (speeds.step / 2)));
  let time = 0;
  for (let k = 0; k < parts; k++) {
    const t = (k + 0.5) / parts;
    const i = cellAt(speeds, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    if (i === undefined || !speeds.at[i]) return Infinity;
    time += metres / parts / speeds.at[i];
  }
  return time;
}

function smooth(
  speeds: Speeds,
  cells: number[],
  seconds: (k: number) => number,
  keep = cells.length - 1,
): Route {
  const spots = cells.map((i) => centre(speeds, i));
  const points = [spots[0]];
  const arrivals = [0];
  let metres = 0;
  for (let k = 0; k < spots.length - 1;) {
    const end = k < keep ? keep : spots.length - 1;
    let next = k + 1;
    for (let jump = 2; k + jump <= end; jump = Math.ceil(jump * 1.5)) {
      const own = seconds(k + jump) - seconds(k);
      if (straight(speeds, spots[k], spots[k + jump]) > own * STRAIGHT) break;
      next = k + jump;
    }
    while (
      next + 1 <= end &&
      straight(speeds, spots[k], spots[next + 1]) <= (seconds(next + 1) - seconds(k)) * STRAIGHT
    )
      next++;
    metres += Math.hypot(spots[next].x - spots[k].x, spots[next].y - spots[k].y);
    points.push(spots[next]);
    arrivals.push(seconds(next));
    k = next;
  }
  return { points, arrivals, metres, seconds: arrivals[arrivals.length - 1] };
}

const chain = ({ from }: Field, i: number) => {
  const cells = [i];
  while (from[cells[cells.length - 1]] >= 0) cells.push(from[cells[cells.length - 1]]);
  return cells;
};

export function trace(field: Field, p: Point): Route | null {
  const i = nearestOpen(field.speeds, p);
  if (i === undefined || !Number.isFinite(field.seconds[i])) return null;
  const cells = chain(field, i).reverse();
  return smooth(field.speeds, cells, (k) => field.seconds[cells[k]]);
}

export function variants(from: Field, to: Field, limit = 0.15): Route[] {
  const { speeds } = from;
  const { cols, rows, step } = speeds;
  const best = from.seconds[to.origin];
  if (!Number.isFinite(best)) return [];
  const [a, b] = [centre(speeds, from.origin), centre(speeds, to.origin)];
  const apart = Math.max(APART, Math.hypot(b.x - a.x, b.y - a.y) * APART_SHARE);
  const block = Math.max(1, Math.round(apart / step / 4));
  const wide = Math.ceil(cols / block);
  const tall = Math.ceil(rows / block);
  const reach = Math.ceil(apart / step / block);
  const taken = new Uint8Array(wide * tall);
  const routes: Route[] = [];
  const blockOf = (i: number) =>
    Math.floor(Math.floor(i / cols) / block) * wide + Math.floor((i % cols) / block);
  const add = (via: number) => {
    const ahead = chain(from, via).reverse();
    const cells = [...ahead, ...chain(to, via).slice(1)];
    if (new Set(cells).size !== cells.length) return;
    if (cells.filter((i) => !taken[blockOf(i)]).length < cells.length * OWN_WAY) return;
    const whole = from.seconds[via] + to.seconds[via];
    const at = (k: number) =>
      k < ahead.length ? from.seconds[cells[k]] : whole - to.seconds[cells[k]];
    routes.push(smooth(speeds, cells, at, ahead.length - 1));
    for (const i of cells) {
      const c = Math.floor((i % cols) / block);
      const r = Math.floor(Math.floor(i / cols) / block);
      for (let y = Math.max(0, r - reach); y <= Math.min(tall - 1, r + reach); y++)
        for (let x = Math.max(0, c - reach); x <= Math.min(wide - 1, c + reach); x++)
          taken[y * wide + x] = 1;
    }
  };
  add(to.origin);
  const spots: { i: number; time: number }[] = [];
  const cheapest = new Map<number, { i: number; time: number }>();
  for (let i = 0; i < from.seconds.length; i++) {
    const time = from.seconds[i] + to.seconds[i];
    if (!(time <= best * (1 + limit))) continue;
    const key = blockOf(i);
    const known = cheapest.get(key);
    if (!known || time < known.time) cheapest.set(key, { i, time });
  }
  spots.push(...[...cheapest.values()].sort((a, b) => a.time - b.time));
  for (const { i } of spots) {
    if (routes.length === 3) break;
    if (!taken[blockOf(i)]) add(i);
  }
  return routes;
}
