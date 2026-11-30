import { tr } from "./i18n";
import type { Point } from "./map/coords";
import type { Side } from "./objects";
import { accelSec, moveInfo, moveKmh, turnSec, type MoveClass } from "./speeds";

export type DrawKind = "arrow" | "route" | "strike" | "brush";
export type Drawing = {
  id: string;
  kind: DrawKind;
  side: Side;
  mv: MoveClass;
  mvs?: MoveClass[];
  pts: Point[];
  wait?: number;
  stops?: Record<number, number>;
  g?: number;
  color?: string;
  width?: number;
};

export const lineMoves = (d: Pick<Drawing, "mv" | "mvs">): MoveClass[] =>
  d.mvs?.length ? d.mvs : [d.mv ?? "logi"];
export const flipStops = (
  stops: Record<number, number> | undefined,
  n: number,
) => {
  if (!stops) return undefined;
  const next: Record<number, number> = {};
  for (const [k, v] of Object.entries(stops)) {
    const i = n - 1 - Number(k);
    if (v > 0 && i > 0 && i < n - 1) next[i] = v;
  }
  return Object.keys(next).length ? next : undefined;
};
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
const turnAngle = (a: Point, b: Point, c: Point) => {
  const x1 = b.x - a.x;
  const y1 = b.y - a.y;
  const x2 = c.x - b.x;
  const y2 = c.y - b.y;
  const d = Math.hypot(x1, y1) * Math.hypot(x2, y2);
  if (!d) return 0;
  const cs = Math.max(-1, Math.min(1, (x1 * x2 + y1 * y2) / d));
  return Math.acos(cs);
};
const cornerCost = (pts: Point[], i: number, mv: MoveClass) => {
  const k = turnSec(mv);
  if (!k || i <= 0 || i >= pts.length - 1) return 0;
  const a = turnAngle(pts[i - 1], pts[i], pts[i + 1]);
  if (a < 0.44) return 0;
  return ((a - 0.44) / (Math.PI - 0.44)) * k;
};
export const travelTime = (
  pts: Point[],
  mv: MoveClass,
  mapK = 1,
  stops?: Record<number, number>,
) => {
  const len = pathLen(pts);
  if (len <= 0) return 0;
  const speed = moveKmh(mv, mapK) / 3.6;
  let sec = len / speed + Math.min(1, len / 60) * accelSec(mv);
  for (let i = 1; i < pts.length - 1; ++i) {
    sec += cornerCost(pts, i, mv) + (stops?.[i] ?? 0);
  }
  return sec;
};
export const routeEta = (
  pts: Point[],
  mv: MoveClass,
  mount = true,
  mapK = 1,
  stops?: Record<number, number>,
) => travelTime(pts, mv, mapK, stops) + (mount ? moveInfo(mv).start : 0);
export const posAtTime = (
  pts: Point[],
  elapsed: number,
  mv: MoveClass,
  mapK = 1,
  stops?: Record<number, number>,
) => {
  const n = pts.length;
  if (n < 2)
    return {
      x: pts[0]?.x ?? 0,
      y: pts[0]?.y ?? 0,
      deg: 0,
      done: true,
      wait: 0,
    };
  const len = pathLen(pts);
  const speed = moveKmh(mv, mapK) / 3.6;
  const acc = Math.min(1, len / 60) * accelSec(mv);
  let rem = Math.max(0, elapsed);
  for (let i = 1; i < n; ++i) {
    const a = pts[i - 1];
    const b = pts[i];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    const dur =
      l / speed +
      (i === 1 ? acc : cornerCost(pts, i - 1, mv) / 2) +
      (i < n - 1 ? cornerCost(pts, i, mv) / 2 : 0);
    const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + 90;
    if (rem < dur) {
      const k = dur > 0 ? rem / dur : 1;
      return {
        x: a.x + (b.x - a.x) * k,
        y: a.y + (b.y - a.y) * k,
        deg,
        done: false,
        wait: 0,
      };
    }
    rem -= dur;
    const stop = i < n - 1 ? (stops?.[i] ?? 0) : 0;
    if (stop > 0 && rem < stop) {
      return { x: b.x, y: b.y, deg, done: false, wait: Math.ceil(stop - rem) };
    }
    rem -= stop;
    if (i === n - 1) {
      return { x: b.x, y: b.y, deg, done: true, wait: 0 };
    }
  }
  return { x: pts[n - 1].x, y: pts[n - 1].y, deg: 0, done: true, wait: 0 };
};
export const startAt = (
  d: Drawing,
  mount: boolean,
  mv: MoveClass = d.mv ?? "logi",
) => (d.wait ?? 0) + (mount ? moveInfo(mv).start : 0);

export const arriveAt = (d: Drawing, mount: boolean, mv: MoveClass, mapK = 1) =>
  startAt(d, mount, mv) + travelTime(d.pts, mv, mapK, d.stops);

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
