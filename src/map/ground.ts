import { materials } from "./navigationMaterials.ts";

export type Ground = {
  step: number;
  cols: number;
  rows: number;
  kind: Uint8Array;
  depth: Uint8Array;
  gap: Uint8Array;
};

export const KINDS: readonly string[] = ["", ...Object.keys(materials)];
export const BRIDGE = 0x40;
export const FENCE = 0x80;
export const DEEP_UNKNOWN = 255;
const HEAD = 8;

export function encodeGround({ step, cols, rows, kind, depth, gap }: Ground): Uint8Array {
  const cells = cols * rows;
  const out = new Uint8Array(HEAD + cells * 3);
  const view = new DataView(out.buffer);
  view.setFloat32(0, step, true);
  view.setUint16(4, cols, true);
  view.setUint16(6, rows, true);
  out.set(kind, HEAD);
  out.set(depth, HEAD + cells);
  out.set(gap, HEAD + cells * 2);
  return out;
}

export function decodeGround(buffer: ArrayBuffer): Ground | null {
  if (buffer.byteLength < HEAD) return null;
  const view = new DataView(buffer);
  const step = view.getFloat32(0, true);
  const cols = view.getUint16(4, true);
  const rows = view.getUint16(6, true);
  const cells = cols * rows;
  if (!(step > 0) || !Number.isFinite(step) || !cells || buffer.byteLength !== HEAD + cells * 3)
    return null;
  return {
    step,
    cols,
    rows,
    kind: new Uint8Array(buffer, HEAD, cells),
    depth: new Uint8Array(buffer, HEAD + cells, cells),
    gap: new Uint8Array(buffer, HEAD + cells * 2, cells),
  };
}
