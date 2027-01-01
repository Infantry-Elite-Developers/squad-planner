import { layerNames, type LayerName } from "./names.ts";
import { sample, scaleOf } from "./pixels.ts";
import { readLine, render } from "./text.ts";
import type { Box, Frame, Gray, Layer } from "./types.ts";

type Look = {
  map: Box;
  line: Box;
  base: number;
  layer: { right: number; up: number; size: number };
};

export type Panel = { map: Box; cell: string; look: Look };

const looks = (w: number): Look[] => [
  {
    map: { x: w / 2 + 82, y: 176, w: w / 2 - 97, h: 799 },
    line: { x: w - 860, y: 110, w: 426, h: 34 },
    base: 24,
    layer: { right: 37, up: 16, size: 21.5 },
  },
  {
    map: { x: 635, y: 127, w: w - 710, h: 918 },
    line: { x: 610, y: 52, w: 330, h: 34 },
    base: 24,
    layer: { right: 42, up: 18, size: 24.5 },
  },
];

const BRIGHT = [210, 190, 170];

export function cellOf(text: string): string | null {
  const m = /(?:^|[^A-Z0-9-])([A-Z])(\d{1,2})-([1-9])-([1-9])(?!\w)/.exec(text);
  return m && Number(m[2]) > 0 ? `${m[1]}${m[2]}-${m[3]}-${m[4]}` : null;
}

export function findPanel(f: Frame): Panel | null {
  for (const look of looks(f.width / scaleOf(f))) {
    const line = sample(f, look.line);
    for (const bright of BRIGHT) {
      const cell = cellOf(readLine(line, look.base, bright));
      if (cell) return { map: look.map, cell, look };
    }
  }
  return null;
}

const SHADE = 0.5;
const SCORE = 0.5;
const OTHER_MAP = 0.04;
const OTHER_LAYER = 0.02;
type Spots = { dx: Int16Array; dy: Int16Array; v: Float32Array };
type Stamp = { n: LayerName; all: Spots; few: Spots };
const FEW = 5;
const FINAL = 30;
const stamps = new Map<number, Stamp[]>();

const spots = (list: number[][]): Spots => ({
  dx: Int16Array.from(list, (p) => p[0]),
  dy: Int16Array.from(list, (p) => p[1]),
  v: Float32Array.from(list, (p) => p[2]),
});

function stampsOf(size: number) {
  let list = stamps.get(size);
  if (list) return list;
  list = layerNames().map((n) => {
    const r = render(n.name, "condensed", size);
    const all: number[][] = [];
    for (let y = 0; y < r.h; y++)
      for (let x = 0; x < r.w; x++) {
        const v = r.v[y * r.w + x];
        const s = x && y ? r.v[(y - 1) * r.w + x - 1] * (1 - Math.min(1, v)) : 0;
        if (v + s > 0.02) all.push([x - r.w + r.left, y - r.base, v - s * SHADE]);
      }
    return { n, all: spots(all), few: spots(all.filter((_, i) => i % FEW === 0)) };
  });
  stamps.set(size, list);
  return list;
}

function fit(a: Gray, t: Spots, right: number, base: number) {
  let best = -1;
  const n = t.v.length;
  for (let my = -2; my <= 2; my++)
    for (let mx = -3; mx <= 3; mx++) {
      let sa = 0;
      let st = 0;
      let aa = 0;
      let tt = 0;
      let at = 0;
      for (let i = 0; i < n; i++) {
        const x = Math.max(0, right + mx + t.dx[i]);
        const p = a.v[(base + my + t.dy[i]) * a.w + x];
        const q = t.v[i];
        sa += p;
        st += q;
        aa += p * p;
        tt += q * q;
        at += p * q;
      }
      const d = (aa - (sa * sa) / n) * (tt - (st * st) / n);
      if (d > 1e-3) best = Math.max(best, (at - (sa * st) / n) / Math.sqrt(d));
    }
  return best;
}

export function readLayer(f: Frame, p: Panel): Layer | null {
  const { right, up, size } = p.look.layer;
  const w = Math.min(440, Math.floor(p.map.w));
  const h = 44;
  const a = sample(f, { x: p.map.x + p.map.w - w, y: p.map.y + p.map.h - h, w, h });
  const scored = stampsOf(size)
    .map((t) => ({ t, s: fit(a, t.few, w - right, h - up) }))
    .sort((x, y) => y.s - x.s)
    .slice(0, FINAL)
    .map(({ t }) => ({ n: t.n, s: fit(a, t.all, w - right, h - up) }));
  const top = scored.reduce((x, y) => (y.s > x.s ? y : x));
  const rival = (ok: (n: LayerName) => boolean) =>
    scored.reduce((m, x) => (ok(x.n) ? Math.max(m, x.s) : m), -1);
  if (top.s < SCORE || top.s - rival((n) => n.map !== top.n.map) < OTHER_MAP) return null;
  const sure = top.s - rival((n) => n.map === top.n.map && n.layer !== top.n.layer) >= OTHER_LAYER;
  return { map: top.n.map, layer: sure ? top.n.layer : null };
}
