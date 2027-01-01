import { materials } from "./navigationMaterials.ts";

export type Ground = {
  step: number;
  cols: number;
  rows: number;
  kind: Uint8Array;
  depth: Uint8Array;
  gap: Uint8Array;
  slope: Uint8Array;
  under?: Under;
};
export type Under = {
  cell: Uint32Array;
  kind: Uint8Array;
  depth: Uint8Array;
  gap: Uint8Array;
  slope: Uint8Array;
};

export const KINDS: readonly string[] = ["", ...Object.keys(materials)];
export const TYPE = 0x1f;
export const WALL = 0x20;
export const BRIDGE = 0x40;
export const FENCE = 0x80;
export const RAMP = 0x20;
export const GAP = 0x1f;
export const OPEN_GAP = 20;
const HEAD = 8;

export function encodeGround(ground: Ground): Uint8Array {
  const { step, cols, rows, under } = ground;
  const cells = cols * rows;
  const more = under?.cell.length ?? 0;
  const out = new Uint8Array(HEAD + cells * 4 + more * 8);
  const view = new DataView(out.buffer);
  view.setFloat32(0, step, true);
  view.setUint16(4, cols, true);
  view.setUint16(6, rows, true);
  const layers = ["kind", "depth", "gap", "slope"] as const;
  layers.forEach((name, k) => out.set(ground[name], HEAD + cells * k));
  const tail = HEAD + cells * 4;
  for (let i = 0; under && i < more; i++) view.setUint32(tail + i * 4, under.cell[i], true);
  if (under) layers.forEach((name, k) => out.set(under[name], tail + more * (4 + k)));
  return out;
}

export function decodeGround(buffer: ArrayBuffer): Ground | null {
  if (buffer.byteLength < HEAD) return null;
  const view = new DataView(buffer);
  const step = view.getFloat32(0, true);
  const cols = view.getUint16(4, true);
  const rows = view.getUint16(6, true);
  const cells = cols * rows;
  const tail = HEAD + cells * 4;
  const more = (buffer.byteLength - tail) / 8;
  if (!(step > 0) || !Number.isFinite(step) || !cells || !Number.isInteger(more) || more < 0)
    return null;
  const layers = (from: number, size: number) => ({
    kind: new Uint8Array(buffer, from, size),
    depth: new Uint8Array(buffer, from + size, size),
    gap: new Uint8Array(buffer, from + size * 2, size),
    slope: new Uint8Array(buffer, from + size * 3, size),
  });
  const ground: Ground = { step, cols, rows, ...layers(HEAD, cells) };
  if (!more) return ground;
  const cell = Uint32Array.from({ length: more }, (_, i) => view.getUint32(tail + i * 4, true));
  if (cell.some((i) => i >= cells)) return null;
  return { ...ground, under: { cell, ...layers(tail + more * 4, more) } };
}
