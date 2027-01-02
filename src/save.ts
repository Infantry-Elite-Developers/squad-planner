import type { Gun, Mark } from "./calc";
import type { Zone } from "./cmd";
import type { Drawing } from "./drawings";
import { okLoss, type Loss } from "./losses";
import type { Placed } from "./objects";
import type { Phase } from "./phases";
import type { Teams } from "./units";
import { okGun, okLine, okMark, okObj, okZone, only, teamsOf } from "./valid";

export type Saved = {
  notebooksMigrated?: boolean;
  owner?: string;
  mapId: string;
  layerId: string;
  us: 0 | 1 | null;
  picked: number[];
  own?: Record<string, number>;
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
let opened = "guest";

function savedBy(owner: string) {
  for (const key of [moved(owner), KEY]) {
    const s = JSON.parse(localStorage.getItem(key) ?? "null") as Saved | null;
    if (s && (!s.owner || s.owner === owner)) return s;
  }
  return null;
}

export function loadLocal(owner: string): Saved | null {
  opened = owner;
  try {
    const s = savedBy(owner);
    if (!s) return null;
    const fix = <T>(rec: unknown, ok: (o: unknown) => o is T) =>
      Object.fromEntries(Object.entries(rec ?? {}).map(([k, v]) => [k, only(v, ok)]));
    return {
      ...s,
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

function keepOther(owner: string) {
  const old = localStorage.getItem(KEY);
  const who = old?.match(/"owner":"([^"]+)"/)?.[1];
  if (old && who && who !== owner) localStorage.setItem(moved(who), old);
}

export function saveLocal(s: Saved, owner: string) {
  try {
    keepOther(owner);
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

export function clearLocal() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(moved(opened));
  for (const key of Object.keys(sessionStorage))
    if (key.startsWith("sqp:notebook:")) sessionStorage.removeItem(key);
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
