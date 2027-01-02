import { weapon } from "../ballistics.ts";
import { gridRef } from "../map/grid.ts";
import type { Reading } from "./read.ts";
import type { Layer } from "./types.ts";

type Point = { x: number; y: number };
export type Memory = { layer: Layer | null; last: Point | null; cell: string; rough: boolean };
export type Act =
  | { do: "none" }
  | { do: "open"; map: string; layer: string | null }
  | { do: "put"; at: Point; rough: boolean };

export const START: Memory = { layer: null, last: null, cell: "", rough: false };
export const SAME = 3;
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

type Gun = { id: string; x: number; y: number; w: string; at?: [number, number] };
type Spot = { at: Point; rough: boolean; icon: string; cell: string };
type Around = {
  claimed: string;
  followed: string | null;
  crews: Record<string, { id: string }[]>;
  me: string | undefined;
  kind: string;
  faction?: string;
};
export type Stand = {
  id: string | null;
  set?: { x: number; y: number; w: string; at?: [number, number] };
};

const KINDS: Record<string, string[]> = {
  deployable_mortars: ["mortar"],
  deployable_hellcannon: ["hellcannon"],
  deployable_ub32rockets: ["ub32"],
  deployable_GMG: ["ags17", "qlz87", "mk19"],
  map_jeep_artillery: ["tech-mortar", "tech-ub32"],
  T_map_trackedapc_artillery: ["m121"],
  T_map_truck_artillery: ["grad"],
};
const BY_HAND = 30;

export const moved = (g: Pick<Gun, "x" | "y" | "at">) =>
  !!g.at && Math.hypot(g.x - g.at[0], g.y - g.at[1]) >= SAME;

export const isGun = (icon: string) => icon in KINDS;

const nearest = (guns: Gun[], far: (g: Gun) => number, limit: number) =>
  guns.reduce<Gun | undefined>((a, g) => (far(g) <= (a ? far(a) : limit) ? g : a), undefined);

export function stand(guns: Gun[], spot: Spot, around: Around): Stand {
  const { at, rough, icon, cell } = spot;
  const { claimed, followed, crews, me, kind, faction } = around;
  const kinds = KINDS[icon] ?? [];
  const theirs = kinds.filter((k) => faction && weapon(k).who.split(" \u00b7 ").includes(faction));
  const likely = theirs.length ? theirs : kinds;
  const fits = (g: Gun) => g.w === "own" || kinds.includes(g.w);
  const away = (g: Gun) => Math.hypot(g.x - at.x, g.y - at.y);
  const seen = (g: Gun) =>
    Math.min(away(g), g.at ? Math.hypot(g.at[0] - at.x, g.at[1] - at.y) : Infinity);
  const free = (g: Gun) => !crews[g.id]?.some((p) => p.id !== me);
  const put = (g?: Gun): Stand => ({
    id: g?.id ?? null,
    set: {
      ...at,
      w: g && fits(g) ? g.w : likely.includes(kind) ? kind : (likely[0] ?? kind),
      ...(rough ? {} : { at: [at.x, at.y] as [number, number] }),
    },
  });
  const right = guns.filter(fits);

  if (rough) {
    const same = right.find((g) => gridRef(g.x, g.y) === cell);
    if (same) return { id: same.id };
  } else {
    const known = nearest(right, seen, SAME);
    if (known && free(known)) {
      return known.at && away(known) <= BY_HAND ? { id: known.id } : put(known);
    }
    if (known && away(known) <= BY_HAND) return { id: known.id };
    const byHand = (g: Gun) => !g.at && free(g);
    const guess =
      nearest(right.filter(byHand), away, BY_HAND) ??
      nearest(
        guns.filter((g) => g.id === claimed && byHand(g)),
        away,
        BY_HAND,
      );
    if (guess) return put(guess);
  }
  const own = guns.find((g) => g.id === followed);
  return put(own && fits(own) && !icon.startsWith("deployable") ? own : undefined);
}
