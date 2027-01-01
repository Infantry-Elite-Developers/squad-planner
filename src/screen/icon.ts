import { isGun } from "./follow.ts";
import { sample, scaleOf } from "./pixels.ts";
import { shapes } from "./shapes.ts";
import { likeness } from "./text.ts";
import type { Box, Frame, Gray } from "./types.ts";

export type Own = { x: number; y: number; kind: "gun" | "other"; icon: string };

const SIDE = 64;
const SIZE = 28;
const OTHERS = 1.2;
const TURN = 10;
const SCORE = 0.75;
const MARGIN = 0.03;
const GLANCE = 0.4;
const NEAR = 5;
const ROOM = 20;
const TINTS = [
  [0, 187, 255],
  [128, 221, 35],
  [255, 195, 0],
  [195, 118, 219],
  [91, 233, 216],
];

const yellow = (r: number, g: number, b: number) =>
  Math.abs(r - g) > 45 ? 0 : Math.min(1, Math.max(0, (Math.min(r, g) - b - 60) / 120));

const close = (t: number[], r: number, g: number, b: number) =>
  Math.min(
    1,
    Math.max(0, (150 - Math.sqrt((r - t[0]) ** 2 + (g - t[1]) ** 2 + (b - t[2]) ** 2)) / 100),
  );

function turned(code: string, deg: number, shrink = 1): Gray {
  const bin = atob(code);
  const v = new Float32Array(SIZE * SIZE);
  const k = (SIDE / SIZE) * shrink;
  const cos = Math.cos((deg * Math.PI) / 180);
  const sin = Math.sin((deg * Math.PI) / 180);
  const n = 3;
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      let sum = 0;
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const px = (x + (i + 0.5) / n - SIZE / 2) * k;
          const py = (y + (j + 0.5) / n - SIZE / 2) * k;
          const sx = Math.floor(px * cos + py * sin + SIDE / 2);
          const sy = Math.floor(py * cos - px * sin + SIDE / 2);
          if (sx < 0 || sy < 0 || sx >= SIDE || sy >= SIDE) continue;
          const at = sy * SIDE + sx;
          sum += (bin.charCodeAt(at >> 3) >> (7 - (at & 7))) & 1;
        }
      v[y * SIZE + x] = sum / (n * n);
    }
  return { v, w: SIZE, h: SIZE };
}

type Shape = { id: string; gun: boolean; views: Gray[] };
let views: Shape[] | undefined;
let small: Shape[] | undefined;

const fixed = (s: Shape) => s.gun && s.id.startsWith("deployable");

const draw = (shrink: number): Shape[] =>
  Object.entries(shapes().icons).map(([id, code]) => ({
    id,
    gun: isGun(id),
    views: Array.from({ length: 360 / TURN }, (_, i) => turned(code, i * TURN, shrink)),
  }));
const shapeList = () => (views ??= draw(1));
const smallGuns = () => (small ??= draw(OTHERS).filter(fixed));

function patches(a: Gray): Box[] {
  const seen = new Uint8Array(a.v.length);
  const out: Box[] = [];
  for (let i = 0; i < a.v.length; i++) {
    if (seen[i] || a.v[i] < 0.5) continue;
    seen[i] = 1;
    const queue = [i];
    let x0 = a.w;
    let y0 = a.h;
    let x1 = 0;
    let y1 = 0;
    while (queue.length) {
      const at = queue.pop()!;
      const x = at % a.w;
      const y = (at - x) / a.w;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      for (let ny = Math.max(0, y - NEAR); ny <= Math.min(a.h - 1, y + NEAR); ny++)
        for (let nx = Math.max(0, x - NEAR); nx <= Math.min(a.w - 1, x + NEAR); nx++) {
          const n = ny * a.w + nx;
          if (seen[n] || a.v[n] < 0.5) continue;
          seen[n] = 1;
          queue.push(n);
        }
    }
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    if (Math.max(w, h) >= 12 && Math.max(w, h) <= 40) out.push({ x: x0, y: y0, w, h });
  }
  return out;
}

type Match = { s: number; x: number; y: number; icon: string };

const near = (p: Box) => ({
  x: Math.round(p.x + p.w / 2 - SIZE / 2),
  y: Math.round(p.y + p.h / 2 - SIZE / 2),
});

function alike(a: Gray, p: Box, list: Shape[]) {
  const { x, y } = near(p);
  return list.some((shape) => shape.views.some((view) => likeness(a, view, x, y) >= GLANCE));
}

function match(a: Gray, p: Box, list: Shape[]): Match {
  const { x, y } = near(p);
  let best = { s: 0, x: 0, y: 0, icon: "" };
  for (const shape of list)
    for (const view of shape.views)
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const s = likeness(a, view, x + dx, y + dy);
          if (s > best.s) best = { s, x: x + dx, y: y + dy, icon: shape.id };
        }
  return best;
}

type Found = Own & { score: number };

const gunAt = (map: Box, m: Match): Found => ({
  kind: "gun",
  icon: m.icon,
  x: map.x + m.x + SIZE / 2,
  y: map.y + m.y + SIZE / 2,
  score: m.s,
});

function findYellow(f: Frame, map: Box): Found | null {
  const a = sample(f, map, yellow);
  const guns = shapeList().filter((s) => s.gun);
  const cars = shapeList().filter((s) => !s.gun);
  let found: Found | null = null;
  for (const p of patches(a)) {
    const gun = match(a, p, guns);
    const rest = match(a, p, cars).s;
    const ok = gun.s >= SCORE && gun.s - rest >= MARGIN;
    const score = Math.max(gun.s, rest);
    if (found && (found.kind === "gun" && !ok ? true : found.score >= score)) continue;
    found = ok
      ? { ...gunAt(map, gun), score }
      : { kind: "other", icon: "", x: map.x + p.x + p.w / 2, y: map.y + p.y + p.h / 2, score };
  }
  return found;
}

function spots(f: Frame, map: Box): Gray[] {
  const w = Math.round(map.w);
  const h = Math.round(map.h);
  const out = TINTS.map(() => ({ v: new Float32Array(w * h), w, h }));
  const k = scaleOf(f);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i =
        (Math.floor((map.y + y + 0.5) * k) * f.width + Math.floor((map.x + x + 0.5) * k)) * 4;
      const r = f.data[i];
      const g = f.data[i + 1];
      const b = f.data[i + 2];
      if (Math.max(r, g, b) - Math.min(r, g, b) < 60) continue;
      for (let t = 0; t < TINTS.length; t++)
        if (close(TINTS[t], r, g, b) > 0.5) out[t].v[y * w + x] = 1;
    }
  return out;
}

function findTinted(f: Frame, map: Box): Found | null {
  const guns = shapeList().filter(fixed);
  const rest = shapeList().filter((s) => !fixed(s));
  let found: Found | null = null;
  spots(f, map).forEach((seen, t) => {
    for (const p of patches(seen)) {
      const box = {
        x: map.x + p.x - ROOM,
        y: map.y + p.y - ROOM,
        w: p.w + 2 * ROOM,
        h: p.h + 2 * ROOM,
      };
      const a = sample(f, box, (r, g, b) => close(TINTS[t], r, g, b));
      const at = { ...p, x: ROOM, y: ROOM };
      if (!alike(a, at, guns)) continue;
      const gun = match(a, at, guns);
      if (gun.s < SCORE || (found && found.score >= gun.s)) continue;
      if (gun.s - match(a, at, smallGuns()).s < MARGIN) continue;
      if (gun.s - match(a, at, rest).s >= MARGIN) found = gunAt(box, gun);
    }
  });
  return found;
}

export function findOwn(f: Frame, map: Box): Own | null {
  const plain = findYellow(f, map);
  const found = plain?.kind === "gun" ? plain : (findTinted(f, map) ?? plain);
  return found && { kind: found.kind, icon: found.icon, x: found.x, y: found.y };
}
