import type { Box, Frame, Gray } from "./types.ts";

export const BASE = 1080;

export const scaleOf = (f: Frame) => f.height / BASE;

type Value = (r: number, g: number, b: number) => number;

const luma: Value = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

export function sample(f: Frame, box: Box, value: Value = luma): Gray {
  const s = scaleOf(f);
  const w = Math.round(box.w);
  const h = Math.round(box.h);
  const v = new Float32Array(w * h);
  const n = Math.max(1, Math.ceil(s));
  const at = (x: number, y: number) => {
    const i =
      (Math.min(f.height - 1, Math.max(0, y)) * f.width + Math.min(f.width - 1, Math.max(0, x))) *
      4;
    return value(f.data[i], f.data[i + 1], f.data[i + 2]);
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const px = (box.x + x + (i + 0.5) / n) * s - 0.5;
          const py = (box.y + y + (j + 0.5) / n) * s - 0.5;
          const x0 = Math.floor(px);
          const y0 = Math.floor(py);
          const fx = px - x0;
          const fy = py - y0;
          if (fx < 1e-6 && fy < 1e-6) sum += at(x0, y0);
          else
            sum +=
              (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) +
              (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
        }
      v[y * w + x] = sum / (n * n);
    }
  return { v, w, h };
}
