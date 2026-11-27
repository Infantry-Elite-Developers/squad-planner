import { tr } from "./i18n";
import type { Point } from "./map/coords";
import type { Side } from "./objects";
import { moveInfo, moveKmh, type MoveClass } from "./speeds";

export type DrawKind = "arrow" | "route" | "strike";
export type Drawing = {
  id: string;
  kind: DrawKind;
  side: Side;
  mv: MoveClass;
  mvs?: MoveClass[];
  pts: Point[];
  wait?: number;
  g?: number;
};

export const lineMoves = (d: Pick<Drawing, "mv" | "mvs">): MoveClass[] =>
  d.mvs?.length ? d.mvs : [d.mv ?? "logi"];

export const pathLen = (pts: Point[]) => {
  let len = 0;
  for (let i = 1; i < pts.length; ++i)
    len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return len;
};

export const fmtLen = (m: number) =>
  m >= 1000
    ? `${(m / 1000).toFixed(2)} ${tr("км")}`
    : `${Math.round(m)} ${tr("м")}`;

export const pointAt = (pts: Point[], dist: number) => {
  for (let i = 1; i < pts.length; ++i) {
    const a = pts[i - 1];
    const b = pts[i];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (dist <= l || i === pts.length - 1) {
      const k = l ? Math.min(dist / l, 1) : 0;
      const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + 90;
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, deg };
    }
    dist -= l;
  }
  return { ...pts[0], deg: 0 };
};

export const startAt = (
  d: Drawing,
  mount: boolean,
  mv: MoveClass = d.mv ?? "logi",
) => (d.wait ?? 0) + (mount ? moveInfo(mv).start : 0);

export const arriveAt = (d: Drawing, mount: boolean, mv: MoveClass, mapK = 1) =>
  startAt(d, mount, mv) + pathLen(d.pts) / (moveKmh(mv, mapK) / 3.6);

export const endAt = (d: Drawing, mount: boolean, mapK = 1) =>
  Math.max(...lineMoves(d).map((mv) => arriveAt(d, mount, mv, mapK)));

export const linePts = (list: Drawing[]) => list.flatMap((d) => d.pts);

export const turnPts = (pts: Point[], deg: number) => {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const r = (deg * Math.PI) / 180;
  const [cs, sn] = [Math.cos(r), Math.sin(r)];
  return pts.map((p) => ({
    x: cx + (p.x - cx) * cs - (p.y - cy) * sn,
    y: cy + (p.x - cx) * sn + (p.y - cy) * cs,
  }));
};
