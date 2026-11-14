import type { Lane, Layer } from "../data/types";

export function possibleLanes(layer: Layer, picked: number[]): Lane[] {
  return layer.lanes.filter((ln) =>
    picked.every((p) => ln.clusters.some((cl) => cl.includes(p))),
  );
}

export function activePts(lanes: Lane[], picked: number[]): Set<number> {
  const act = new Set<number>();
  for (const ln of lanes)
    for (const cl of ln.clusters) {
      const ch = cl.find((i) => picked.includes(i));
      for (const i of cl) if (ch === undefined || ch === i) act.add(i);
    }
  return act;
}

export function posNums(
  lanes: Lane[],
  act: Set<number>,
  us: 0 | 1,
): Map<number, Set<number>> {
  const res = new Map<number, Set<number>>();
  for (const ln of lanes) {
    const n = ln.clusters.length;
    ln.clusters.forEach((cl, ci) => {
      const num = us === 0 ? ci + 1 : n - ci;
      for (const i of cl) {
        if (!act.has(i)) continue;
        if (!res.has(i)) res.set(i, new Set());
        res.get(i)!.add(num);
      }
    });
  }
  return res;
}

export function allPts(layer: Layer): number[] {
  const s = new Set<number>();
  for (const ln of layer.lanes)
    for (const cl of ln.clusters) for (const i of cl) s.add(i);
  return [...s];
}
