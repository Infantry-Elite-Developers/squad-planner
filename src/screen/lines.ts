import { GRID_STEP } from "../map/grid.ts";
import { sample } from "./pixels.ts";
import type { Box, Frame, Gray } from "./types.ts";

type Point = { x: number; y: number };
type Axis = { d: Float32Array; mean: number; icon: number; from: number };
type Fit = { scale: number; x: number; y: number; score: number };

const CELL = GRID_STEP / 9;
const SLACK = 2;
const SMALL = 0.15;
const LARGE = 8;
const STEP = 1.0025;
const DEEP = 40;
const SCORE = 45;
const RIVAL = 0.85;
const APART = 4;

function median(a: Gray, i: number, across: boolean) {
  const bins = new Uint16Array(256);
  const n = across ? a.h : a.w;
  for (let j = 0; j < n; j++) bins[a.v[across ? j * a.w + i : i * a.w + j] | 0]++;
  let left = n / 2;
  for (let b = 0; b < 256; b++) if ((left -= bins[b]) <= 0) return b;
  return 255;
}

function dark(a: Gray, across: boolean) {
  const n = across ? a.w : a.h;
  const m = Float32Array.from({ length: n }, (_, i) => median(a, i, across));
  const d = new Float32Array(n);
  for (let i = 7; i < n - 7; i++) {
    const near = (m[i - 6] + m[i - 5] + m[i - 4] + m[i + 4] + m[i + 5] + m[i + 6]) / 6;
    d[i] = Math.min(DEEP, Math.max(0, near - m[i]));
  }
  return d;
}

function pull(a: Axis, at: number, scale: number, gap: number) {
  const first = Math.ceil((at - a.icon / scale) / gap);
  const last = Math.floor((at + (a.d.length - 1 - a.icon) / scale) / gap);
  let sum = 0;
  let n = 0;
  for (let k = first; k <= last; k++) {
    const px = a.icon + (k * gap - at) * scale;
    const i = Math.floor(px);
    if (i < 7 || i >= a.d.length - 8) continue;
    sum += a.d[i] * (1 - px + i) + a.d[i + 1] * (px - i) - a.mean;
    n++;
  }
  return n ? sum / Math.sqrt(n) : 0;
}

function slide(a: Axis, scale: number) {
  const step = Math.min(CELL / 8, 0.5 / scale);
  let best = { at: a.from, s: 0 };
  for (let at = a.from - SLACK; at <= a.from + CELL + SLACK; at += step) {
    const s = Math.max(pull(a, at, scale, GRID_STEP), pull(a, at, scale, GRID_STEP / 3));
    if (s > best.s) best = { at, s };
  }
  return best;
}

export function locate(f: Frame, map: Box, icon: Point, corner: Point): Point | null {
  const a = sample(f, map);
  const axis = (across: boolean, at: number, from: number): Axis => {
    const d = dark(a, across);
    return { d, mean: d.reduce((s, v) => s + v, 0) / d.length, icon: at, from };
  };
  const ax = axis(true, icon.x - map.x - 0.5, corner.x);
  const ay = axis(false, icon.y - map.y - 0.5, corner.y);
  const fits: Fit[] = [];
  for (let scale = SMALL; scale < LARGE; scale *= STEP) {
    const x = slide(ax, scale);
    const y = slide(ay, scale);
    fits.push({ scale, x: x.at, y: y.at, score: Math.min(x.s, y.s) * 2 });
  }
  const top = fits.reduce((m, v) => (v.score > m.score ? v : m));
  if (top.score < SCORE) return null;
  const rival = fits.some(
    (v) => v.score > top.score * RIVAL && Math.hypot(v.x - top.x, v.y - top.y) > APART,
  );
  return rival ? null : { x: top.x, y: top.y };
}
