import fonts from "./glyphs.json" with { type: "json" };
import type { Gray } from "./types.ts";

export type FontName = "regular" | "condensed";
type Glyph = { x: number; y: number; w: number; h: number; step: number; bits: Uint8Array };

const PAD = 3;
const cache = new Map<string, Glyph>();

function glyph(font: FontName, c: string): Glyph | undefined {
  const key = font + c;
  const hit = cache.get(key);
  if (hit) return hit;
  const raw = (
    fonts[font].glyphs as unknown as Record<
      string,
      [number, number, number, number, number, string]
    >
  )[c];
  if (!raw) return;
  const bin = atob(raw[5]);
  const bits = new Uint8Array(raw[2] * raw[3]);
  for (let i = 0; i < bits.length; i++) bits[i] = (bin.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1;
  const g = { x: raw[0], y: raw[1], w: raw[2], h: raw[3], step: raw[4], bits };
  cache.set(key, g);
  return g;
}

export type Ink = Gray & { base: number; left: number };

export function render(text: string, font: FontName, size: number, phase = 0): Ink {
  const k = size / fonts[font].px;
  const list = [...text].map((c) => glyph(font, c)).filter((g) => !!g);
  const width = list.reduce((a, g) => a + g.step, 0) * k;
  const w = Math.ceil(width) + PAD * 2;
  const base = Math.ceil(size * 0.8) + PAD;
  const h = base + Math.ceil(size * 0.25) + PAD;
  const v = new Float32Array(w * h);
  let pen = 0;
  for (const g of list) {
    for (let y = 0; y < g.h; y++)
      for (let x = 0; x < g.w; x++) {
        if (!g.bits[y * g.w + x]) continue;
        const tx = Math.floor((pen + g.x + x + 0.5) * k + PAD + phase);
        const ty = Math.floor((g.y + y + 0.5) * k + base);
        if (tx >= 0 && tx < w && ty >= 0 && ty < h) v[ty * w + tx] += k * k;
      }
    pen += g.step;
  }
  return { v, w, h, base, left: PAD };
}

type Window = { x: number; y: number; w: number; h: number };

export function likeness(
  a: Gray,
  t: Gray,
  x0: number,
  y0: number,
  win: Window = { x: x0, y: y0, w: t.w, h: t.h },
) {
  let n = 0;
  let sa = 0;
  let st = 0;
  let aa = 0;
  let tt = 0;
  let at = 0;
  const right = Math.min(a.w, win.x + win.w);
  const bottom = Math.min(a.h, win.y + win.h);
  for (let y = Math.max(0, win.y); y < bottom; y++)
    for (let x = Math.max(0, win.x); x < right; x++) {
      const tx = x - x0;
      const ty = y - y0;
      const inside = tx >= 0 && ty >= 0 && tx < t.w && ty < t.h;
      const i = ty * t.w + tx;
      const p = a.v[y * a.w + x];
      const q = inside ? t.v[i] : 0;
      n++;
      sa += p;
      st += q;
      aa += p * p;
      tt += q * q;
      at += p * q;
    }
  if (!n) return 0;
  const va = aa - (sa * sa) / n;
  const vt = tt - (st * st) / n;
  return va < 1e-3 || vt < 1e-6 ? 0 : (at - (sa * st) / n) / Math.sqrt(va * vt);
}

const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-:";
const SIZE = 21;
const GAP = 18;
const PHASES = [0, 0.25, 0.5, 0.75];
const inks: { c: string; ink: Ink; w: number; x: number }[] = [];

function alphabet() {
  if (!inks.length)
    for (const c of CHARS) {
      const g = glyph("regular", c)!;
      const k = SIZE / fonts.regular.px;
      for (const p of PHASES)
        inks.push({ c, ink: render(c, "regular", SIZE, p), w: g.w * k, x: g.x * k });
    }
  return inks;
}

export function readLine(src: Gray, base: number, bright: number): string {
  const a = { ...src, v: src.v.map((p) => Math.max(0, p - bright + 50)) };
  const lit = (x: number) => {
    for (let y = Math.max(0, base - 18); y < Math.min(a.h, base + 5); y++)
      if (a.v[y * a.w + x] > 50) return true;
    return false;
  };
  let out = "";
  let end = -1;
  for (let x = 0; x < a.w; x++) {
    if (!lit(x)) continue;
    const from = x;
    while (x < a.w && lit(x)) x++;
    if (end >= 0 && from - end > GAP) out += " ";
    end = x;
    const win = { x: from - 2, y: base - 17, w: x - from + 4, h: 20 };
    let best = { c: "?", s: 0.7 };
    for (const { c, ink, w, x: inset } of alphabet()) {
      if (Math.abs(w - (x - from)) > 4) continue;
      const lead = Math.round(from + (x - from - w) / 2 - inset) - ink.left;
      for (let dx = -2; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++) {
          const s = likeness(a, ink, lead + dx, base - ink.base + dy, win);
          if (s > best.s) best = { c, s };
        }
    }
    out += best.c;
  }
  return out;
}
