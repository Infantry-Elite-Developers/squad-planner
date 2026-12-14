import { ABILITIES, type Zone } from "./cmd";
import type { Drawing } from "./drawings";
import type { Point } from "./map/coords";
import { OBJECTS, type Placed } from "./objects";
import { MOVES } from "./speeds";
import type { Teams } from "./units";

const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
const str = (v: unknown) => typeof v === "string" && v.length > 0;
const opt = (v: unknown, ok: (v: unknown) => boolean) => v === undefined || ok(v);
const int = (v: unknown) => Number.isInteger(v);
const one = (list: unknown[]) => (v: unknown) => list.includes(v);
const pt = (p: unknown) => !!p && num((p as Point).x) && num((p as Point).y);
const side = (v: unknown) => v === "blue" || v === "red";
const types = OBJECTS.map((o) => o.id);
const move = one(MOVES.map((m) => m.id));
const hex = (v: unknown) => typeof v === "string" && /^#[0-9a-f]{3,8}$/i.test(v);

export const okObj = (o: unknown): o is Placed => {
  const p = o as Placed;
  return (
    !!p &&
    str(p.id) &&
    one(types)(p.type) &&
    side(p.side) &&
    num(p.x) &&
    num(p.y) &&
    opt(p.angle, num) &&
    opt(p.g, int) &&
    opt(p.name, (v) => typeof v === "string")
  );
};

const moves = (v: unknown) => v === undefined || (Array.isArray(v) && v.every(move));
const stops = (v: unknown) =>
  !!v &&
  typeof v === "object" &&
  !Array.isArray(v) &&
  Object.entries(v).every(([k, s]) => /^[1-9]\d{0,4}$/.test(k) && num(s) && (s as number) >= 0);

export const okLine = (o: unknown): o is Drawing => {
  const d = o as Drawing;
  return (
    !!d &&
    str(d.id) &&
    one(["arrow", "route", "strike", "brush"])(d.kind) &&
    side(d.side) &&
    opt(d.mv, move) &&
    moves(d.mvs) &&
    opt(d.wait, num) &&
    opt(d.stops, stops) &&
    opt(d.g, int) &&
    opt(d.color, hex) &&
    opt(d.width, (v) => num(v) && (v as number) > 0 && (v as number) <= 30) &&
    Array.isArray(d.pts) &&
    d.pts.length >= 2 &&
    d.pts.every(pt)
  );
};

export const okZone = (o: unknown): o is Zone => {
  const z = o as Zone;
  if (!z || !str(z.id) || !pt(z.a) || !pt(z.b)) return false;
  if (z.kind === "fire" || z.kind === "sector")
    return (
      opt(z.w, num) &&
      opt(z.v, one(["mortar", "rocket"])) &&
      opt(z.c, hex) &&
      opt(z.pts, (p) => Array.isArray(p) && p.length >= 3 && p.every(pt))
    );
  return (
    one(["arty", "carpet", "plane", "uav", "mortar"])(z.kind) &&
    opt(z.v, one(ABILITIES.map((a) => a.id)))
  );
};

export const okTeams = (t: unknown): t is Teams => {
  const x = t as Teams;
  return !!x && typeof x.blue === "object" && !!x.blue && typeof x.red === "object" && !!x.red;
};

export const only = <T>(list: unknown, ok: (o: unknown) => o is T): T[] =>
  Array.isArray(list) ? list.filter(ok) : [];

export const texts = (rec: unknown): Record<string, string> =>
  rec && typeof rec === "object"
    ? Object.fromEntries(Object.entries(rec).filter(([, v]) => typeof v === "string"))
    : {};

export const nums = (list: unknown): number[] =>
  Array.isArray(list) ? list.filter((v): v is number => num(v)) : [];

export const hexes = (rec: unknown): Record<string, string> =>
  Object.fromEntries(Object.entries(texts(rec)).filter(([, v]) => hex(v)));

export const okColor = hex;

export const okTeam = (v: unknown): v is number => v === 0 || v === 1 || v === 2;

export const owners = (rec: unknown): Record<string, number> =>
  rec && typeof rec === "object"
    ? Object.fromEntries(Object.entries(rec).filter(([, v]) => okTeam(v)))
    : {};
