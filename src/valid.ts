import { okLoss } from "./losses";
import { hex } from "../shared/ping";
import { WEAPONS, type Own } from "./ballistics";
import type { Gun, Mark } from "./calc";
import { ABILITIES, type Zone } from "./cmd";
import type { Drawing } from "./drawings";
import type { Point } from "./map/coords";
import { OBJECTS, type Placed } from "./objects";
import { MOVES } from "./speeds";
import { FACTIONS, NO_TEAMS, type Team, type Teams } from "./units";

const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
const str = (v: unknown) => typeof v === "string" && v.length > 0;
const opt = (v: unknown, ok: (v: unknown) => boolean) => v === undefined || ok(v);
const int = (v: unknown) => Number.isInteger(v);
const one = (list: unknown[]) => (v: unknown) => list.includes(v);
const pt = (p: unknown) => !!p && num((p as Point).x) && num((p as Point).y);
const side = (v: unknown) => v === "blue" || v === "red";
const types = OBJECTS.map((o) => o.id);
const move = one(MOVES.map((m) => m.id));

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

export const okOwn = (v: unknown): v is Own => {
  const o = v as Own;
  return (
    !!o &&
    num(o.v) &&
    o.v > 0 &&
    num(o.gs) &&
    o.gs > 0 &&
    num(o.moa) &&
    o.moa >= 0 &&
    (o.unit === "deg" || o.unit === "mil")
  );
};

export const okKind = (v: unknown): v is string => v === "own" || WEAPONS.some((w) => w.id === v);

const okPair = (v: unknown): v is [number, number] =>
  Array.isArray(v) && v.length === 2 && v.every(num);

export const okGun = (o: unknown): o is Gun => {
  const g = o as Gun;
  return (
    !!g &&
    str(g.id) &&
    int(g.n) &&
    g.n > 0 &&
    num(g.x) &&
    num(g.y) &&
    okKind(g.w) &&
    hex(g.c) &&
    opt(g.own, okOwn) &&
    opt(g.at, okPair)
  );
};

export const okMark = (o: unknown): o is Mark => {
  const m = o as Mark;
  return (
    !!m &&
    str(m.id) &&
    int(m.n) &&
    m.n > 0 &&
    num(m.x) &&
    num(m.y) &&
    typeof m.name === "string" &&
    opt(m.hi, (v) => typeof v === "boolean")
  );
};

const okSide = (v: unknown): v is Team => {
  const t = v as Team;
  return (
    !!t &&
    (t.faction === "" || one(FACTIONS)(t.faction)) &&
    opt(t.type, (x) => typeof x === "string")
  );
};

export const teamsOf = (v: unknown): Teams | undefined => {
  const t = v as Teams;
  if (!t || typeof t !== "object") return undefined;
  if (okSide(t.blue) && okSide(t.red)) return t;
  return {
    blue: okSide(t.blue) ? t.blue : NO_TEAMS.blue,
    red: okSide(t.red) ? t.red : NO_TEAMS.red,
  };
};

export const KNOWN: Record<string, (o: unknown) => boolean> = {
  objs: okObj,
  lines: okLine,
  z: okZone,
  gn: (v) => typeof v === "string",
  gc: hex,
  hx: (v) => okTeam(v),
  mg: okGun,
  mt: okMark,
  ls: okLoss,
};

export const known = (name: string, v: unknown) => !KNOWN[name] || KNOWN[name](v);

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
