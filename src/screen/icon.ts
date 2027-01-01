import icons from "./icons.json" with { type: "json" };
import { isGun } from "./follow.ts";
import { sample } from "./pixels.ts";
import { likeness } from "./text.ts";
import type { Box, Frame, Gray } from "./types.ts";

export type Own = { x: number; y: number; kind: "gun" | "other"; icon: string };

const SIDE = 64;
const SIZE = 28;
const TURN = 10;
const SCORE = 0.75;
const MARGIN = 0.03;
const NEAR = 5;

const yellow = (r: number, g: number, b: number) =>
  Math.abs(r - g) > 45 ? 0 : Math.min(1, Math.max(0, (Math.min(r, g) - b - 60) / 120));

function turned(code: string, deg: number): Gray {
  const bin = atob(code);
  const v = new Float32Array(SIZE * SIZE);
  const k = SIDE / SIZE;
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

let shapes: { id: string; gun: boolean; views: Gray[] }[] | undefined;

const shapeList = () =>
  (shapes ??= Object.entries(icons).map(([id, code]) => ({
    id,
    gun: isGun(id),
    views: Array.from({ length: 360 / TURN }, (_, i) => turned(code, i * TURN)),
  })));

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

export function findOwn(f: Frame, map: Box): Own | null {
  const a = sample(f, map, yellow);
  let found: (Own & { score: number }) | null = null;
  for (const p of patches(a)) {
    const left = Math.round(p.x + p.w / 2 - SIZE / 2);
    const top = Math.round(p.y + p.h / 2 - SIZE / 2);
    let gun = { s: 0, x: 0, y: 0, icon: "" };
    let rest = 0;
    for (const shape of shapeList())
      for (const view of shape.views)
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) {
            const s = likeness(a, view, left + dx, top + dy);
            if (!shape.gun) rest = Math.max(rest, s);
            else if (s > gun.s) gun = { s, x: left + dx, y: top + dy, icon: shape.id };
          }
    const ok = gun.s >= SCORE && gun.s - rest >= MARGIN;
    const score = Math.max(gun.s, rest);
    if (found && (found.kind === "gun" && !ok ? true : found.score >= score)) continue;
    found = ok
      ? {
          kind: "gun",
          icon: gun.icon,
          x: map.x + gun.x + SIZE / 2,
          y: map.y + gun.y + SIZE / 2,
          score,
        }
      : { kind: "other", icon: "", x: map.x + p.x + p.w / 2, y: map.y + p.y + p.h / 2, score };
  }
  return found && { kind: found.kind, icon: found.icon, x: found.x, y: found.y };
}
