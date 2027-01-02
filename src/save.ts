import type { Gun, Mark } from "./calc";
import type { Zone } from "./cmd";
import type { Drawing } from "./drawings";
import { okLoss, type Loss } from "./losses";
import { mapsInfo } from "./map/maps";
import type { Placed } from "./objects";
import type { Phase } from "./phases";
import type { Teams } from "./units";
import { nums, okGun, okLine, okMark, okObj, okZone, only, owners, teamsOf } from "./valid";

export type Lay = {
  layerId: string;
  us: 0 | 1 | null;
  picked: number[];
  own: Record<string, number>;
};

export type Saved = {
  notebooksMigrated?: boolean;
  owner?: string;
  mapId: string;
  layerId: string;
  us: 0 | 1 | null;
  picked: number[];
  own?: Record<string, number>;
  lays?: Record<string, Lay>;
  plans: Record<string, Placed[]>;
  lines: Record<string, Drawing[]>;
  teams?: Teams;
  gnames?: Record<string, Record<number, string>>;
  gcols?: Record<string, Record<number, string>>;
  zones?: Record<string, Zone[]>;
  guns?: Record<string, Gun[]>;
  marks?: Record<string, Mark[]>;
  losses?: Loss[];
  phases?: Record<string, Phase[]>;
  phase?: Record<string, string>;
};

const KEY = "sqp:v1";
const moved = (owner: string) => "sqp:moved:" + owner;

function savedBy(owner: string) {
  for (const key of [moved(owner), KEY]) {
    const s = JSON.parse(localStorage.getItem(key) ?? "null") as Saved | null;
    if (s && (!s.owner || s.owner === owner)) return s;
  }
  return null;
}

function onLayer(s: Saved): Saved {
  const layers = mapsInfo[s.mapId]?.layers;
  if (!layers?.length || layers.some((l) => l.id === s.layerId)) return s;
  return { ...s, layerId: layers[0].id, picked: [], own: {} };
}

function laysOf(rec: unknown): Record<string, Lay> {
  const out: Record<string, Lay> = {};
  for (const [map, v] of Object.entries((rec ?? {}) as Record<string, Partial<Lay> | null>)) {
    const layerId = v?.layerId;
    if (!layerId || !mapsInfo[map]?.layers.some((l) => l.id === layerId)) continue;
    const us = v.us === 0 || v.us === 1 ? v.us : null;
    out[map] = { layerId, us, picked: nums(v.picked), own: owners(v.own) };
  }
  return out;
}

export function loadLocal(owner: string): Saved | null {
  try {
    const s = savedBy(owner);
    if (!s) return null;
    const fix = <T>(rec: unknown, ok: (o: unknown) => o is T) =>
      Object.fromEntries(Object.entries(rec ?? {}).map(([k, v]) => [k, only(v, ok)]));
    return {
      ...onLayer(s),
      lays: laysOf(s.lays),
      plans: fix(s.plans, okObj),
      lines: fix(s.lines, okLine),
      zones: fix(s.zones, okZone),
      guns: s.guns && fix(s.guns, okGun),
      marks: s.marks && fix(s.marks, okMark),
      losses: only(s.losses, okLoss),
      teams: teamsOf(s.teams),
    };
  } catch {
    return null;
  }
}

export function saveLocal(s: Saved, owner: string) {
  try {
    const { guns, marks, ...plan } = s;
    sessionStorage.setItem("sqp:notebook:" + owner, JSON.stringify({ guns, marks }));
    localStorage.setItem(
      KEY,
      JSON.stringify({ ...plan, owner, notebooksMigrated: true, guns: {}, marks: {} }),
    );
    localStorage.removeItem(moved(owner));
    return true;
  } catch {
    return false;
  }
}

export type Shared = {
  v: 1;
  m: string;
  l: string;
  u: 0 | 1 | 2;
  p: number[];
  o: Placed[];
  d: Drawing[];
  f?: { n: string; o: Placed[]; d: Drawing[] }[];
  t?: Teams;
  gn?: Record<number, string>;
  gc?: Record<number, string>;
  z?: Zone[];
  hx?: Record<string, number>;
  mg?: Gun[];
  mt?: Mark[];
};

export const mainOf = (u: unknown): 0 | 1 | null => (u === 2 ? null : u === 1 ? 1 : 0);
export const mainCode = (main: 0 | 1 | null) => main ?? 2;

const toB64 = (b: Uint8Array) => {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const fromB64 = (s: string) => {
  const t = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(t, (c) => c.charCodeAt(0));
};

async function pipe(part: BlobPart, ts: CompressionStream | DecompressionStream) {
  const out = new Blob([part])
    .stream()
    .pipeThrough(ts as unknown as TransformStream<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export async function encodeShare(s: Shared) {
  return toB64(await pipe(JSON.stringify(s), new CompressionStream("deflate")));
}

export async function decodeShare(code: string): Promise<Shared | null> {
  try {
    const raw = await pipe(fromB64(code), new DecompressionStream("deflate"));
    const s = JSON.parse(new TextDecoder().decode(raw));
    return s?.v === 1 ? (s as Shared) : null;
  } catch {
    return null;
  }
}
