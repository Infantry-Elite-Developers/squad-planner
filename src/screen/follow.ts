import { gridRef } from "../map/grid.ts";
import type { Reading } from "./read.ts";
import type { Layer } from "./types.ts";

type Point = { x: number; y: number };
export type Memory = { layer: Layer | null; last: Point | null; rough: boolean };
export type Act =
  | { do: "none" }
  | { do: "open"; map: string; layer: string | null }
  | { do: "put"; at: Point; rough: boolean };

export const START: Memory = { layer: null, last: null, rough: false };
const SAME = 5;
const NONE: Act = { do: "none" };

export function follow(
  was: Memory,
  r: Reading | null,
  mapId: string,
): { memory: Memory; act: Act } {
  if (!r) return { memory: was, act: NONE };
  let memory = was;
  if (r.layer && (r.layer.map !== was.layer?.map || r.layer.layer !== was.layer.layer))
    memory = { ...START, layer: r.layer };
  if (!memory.layer) return { memory, act: NONE };
  const { map, layer } = memory.layer;
  if (map !== mapId) return { memory, act: { do: "open", map, layer } };
  if (!r.at) return { memory, act: NONE };
  const { rough, ...at } = r.at;
  const { last } = memory;
  if (last) {
    const same = rough
      ? gridRef(last.x, last.y) === gridRef(at.x, at.y)
      : !memory.rough && Math.hypot(last.x - at.x, last.y - at.y) < SAME;
    if (same) return { memory, act: NONE };
  }
  return { memory: { ...memory, last: at, rough }, act: { do: "put", at, rough } };
}
