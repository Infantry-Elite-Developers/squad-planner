import type { Reading } from "./read.ts";
import type { Layer } from "./types.ts";

type Point = { x: number; y: number };
export type Memory = { layer: Layer | null; last: Point | null; cell: string; rough: boolean };
export type Act =
  | { do: "none" }
  | { do: "open"; map: string; layer: string | null }
  | { do: "put"; at: Point; rough: boolean };

export const START: Memory = { layer: null, last: null, cell: "", rough: false };
const SAME = 5;
const NONE: Act = { do: "none" };

function learn(was: Memory, seen: Layer | null): Memory {
  const old = was.layer;
  if (!seen || (old?.map === seen.map && (!seen.layer || seen.layer === old.layer))) return was;
  if (old?.map === seen.map && !old.layer) return { ...was, layer: seen };
  return { ...START, layer: seen };
}

export function follow(
  was: Memory,
  r: Reading | null,
  mapId: string,
  here = true,
): { memory: Memory; act: Act } {
  if (!r) return { memory: was, act: NONE };
  const memory = learn(was, r.layer);
  if (!memory.layer) return { memory, act: NONE };
  const { map, layer } = memory.layer;
  if (map !== mapId) return { memory, act: { do: "open", map, layer } };
  if (!r.at) return { memory, act: NONE };
  const { rough, ...at } = r.at;
  const { last } = memory;
  if (last && here) {
    const same = rough
      ? memory.cell === r.cell
      : !memory.rough && Math.hypot(last.x - at.x, last.y - at.y) < SAME;
    if (same) return { memory, act: NONE };
  }
  return {
    memory: { ...memory, last: at, cell: r.cell, rough },
    act: { do: "put", at, rough },
  };
}

type Crew = Record<string, { id: string }[]>;

export function whose(
  id: string | null,
  guns: { id: string }[],
  claimed: string,
  crews: Crew,
  me: string | undefined,
): string | null {
  const own = id ?? claimed;
  if (!guns.some((g) => g.id === own)) return null;
  return id || !crews[own]?.some((p) => p.id !== me) ? own : null;
}
