import type { Layer } from "../data/types";

export function allPts(layer: Layer): number[] {
  const s = new Set<number>();
  for (const ln of layer.lanes)
    for (const cl of ln.clusters) for (const i of cl) s.add(i);
  return [...s];
}
