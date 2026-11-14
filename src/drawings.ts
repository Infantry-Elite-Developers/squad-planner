import type { Point } from "./map/coords";
import type { Side } from "./objects";
import type { MoveClass } from "./speeds";

export type DrawKind = "arrow" | "route";
export type Drawing = { id: string; kind: DrawKind; side: Side; mv: MoveClass; pts: Point[] };

export const pathLen = (pts: Point[]) => {
  let len = 0;
  for (let i = 1; i < pts.length; ++i)
    len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return len;
};

export const fmtLen = (m: number) =>
  m >= 1000 ? `${(m / 1000).toFixed(2)} км` : `${Math.round(m)} м`;
