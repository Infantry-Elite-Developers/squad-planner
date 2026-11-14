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
