import type { Fall } from "./ballistics.ts";

export const GAP = 6;

export type Gaps = { inner: number; hurt: number; graze: number };

export function visible({ inner, hurt, graze }: Gaps, scale: number) {
  const far = (m: number) => m > 0 && m * scale >= GAP;
  const edge = far(graze);
  return {
    inner: far(inner),
    hurt: far(hurt) && (!edge || far(graze - hurt)),
    graze: edge,
  };
}

export const between = (outer: Fall[], inner: Fall[]) =>
  outer.reduce((min, p, i) => {
    const q = inner[i];
    return p.ok && q?.ok ? Math.min(min, Math.hypot(p.x - q.x, p.y - q.y)) : min;
  }, Infinity);
