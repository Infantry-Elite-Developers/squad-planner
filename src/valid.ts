import type { Zone } from "./cmd";
import type { Drawing } from "./drawings";
import type { Point } from "./map/coords";
import type { Placed } from "./objects";
import type { Teams } from "./units";

const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
const str = (v: unknown) => typeof v === "string" && v.length > 0;
const pt = (p: unknown) => !!p && num((p as Point).x) && num((p as Point).y);
const side = (v: unknown) => v === "blue" || v === "red";

export const okObj = (o: unknown): o is Placed => {
  const p = o as Placed;
  return (
    !!p && str(p.id) && str(p.type) && side(p.side) && num(p.x) && num(p.y)
  );
};

const moves = (v: unknown) =>
  v === undefined || (Array.isArray(v) && v.every(str));

export const okLine = (o: unknown): o is Drawing => {
  const d = o as Drawing;
  return (
    !!d &&
    str(d.id) &&
    str(d.kind) &&
    side(d.side) &&
    moves(d.mvs) &&
    Array.isArray(d.pts) &&
    d.pts.length >= 2 &&
    d.pts.every(pt)
  );
};

export const okZone = (o: unknown): o is Zone => {
  const z = o as Zone;
  return !!z && str(z.id) && str(z.kind) && pt(z.a) && pt(z.b);
};

export const okTeams = (t: unknown): t is Teams => {
  const x = t as Teams;
  return (
    !!x &&
    typeof x.blue === "object" &&
    !!x.blue &&
    typeof x.red === "object" &&
    !!x.red
  );
};

export const only = <T>(list: unknown, ok: (o: unknown) => o is T): T[] =>
  Array.isArray(list) ? list.filter(ok) : [];

export const texts = (rec: unknown): Record<string, string> =>
  rec && typeof rec === "object"
    ? Object.fromEntries(
        Object.entries(rec).filter(([, v]) => typeof v === "string"),
      )
    : {};

export const nums = (list: unknown): number[] =>
  Array.isArray(list) ? list.filter((v): v is number => num(v)) : [];
