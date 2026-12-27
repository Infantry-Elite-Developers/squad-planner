import type { Point } from "./coords.ts";

export function readDepthGrid(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  if (view.byteLength < 20) return;
  const x = view.getFloat32(0, true);
  const y = view.getFloat32(4, true);
  const step = view.getFloat32(8, true);
  const cols = view.getUint16(12, true);
  const rows = view.getUint16(14, true);
  const level = view.getFloat32(16, true);
  if (
    cols < 2 ||
    rows < 2 ||
    ![x, y, step, level].every(Number.isFinite) ||
    step <= 0 ||
    buffer.byteLength !== 20 + cols * rows * 2
  )
    return;
  const read = (col: number, row: number) => view.getInt16(20 + (row * cols + col) * 2, true);
  return (point: Point) => {
    const u = (point.x - x) / step;
    const v = (point.y - y) / step;
    if (u < 0 || v < 0 || u >= cols - 1 || v >= rows - 1) return;
    const col = Math.floor(u);
    const row = Math.floor(v);
    const samples = [
      read(col, row),
      read(col + 1, row),
      read(col, row + 1),
      read(col + 1, row + 1),
    ];
    if (samples.includes(32767)) return;
    const a = u - col;
    const b = v - row;
    const depth =
      ((samples[0] * (1 - a) + samples[1] * a) * (1 - b) +
        (samples[2] * (1 - a) + samples[3] * a) * b) /
      100;
    return { depth: Math.max(0, depth), elevation: level - depth };
  };
}
