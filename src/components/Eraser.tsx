import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import { CARPET_WIDTH, isCircle, isFire, strikeOf, stripCorners, type Zone } from "../cmd";
import type { Drawing } from "../drawings";
import { fromLatLng, type Point } from "../map/coords";
import type { Placed } from "../objects";
import type { ToolId } from "../tools";

function segDist(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  if (!l2) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function inPoly(p: Point, poly: Point[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    if (yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

type Props = {
  tool: ToolId;
  objects: Placed[];
  drawings: Drawing[];
  zones: Zone[];
  onErase: (hits: { objs: string[]; lines: string[]; zones: string[] }, more: boolean) => void;
};

export default function Eraser({ tool, objects, drawings, zones, onErase }: Props) {
  const map = useMap();
  const state = useRef({ objects, drawings, zones, onErase });
  state.current = { objects, drawings, zones, onErase };

  useEffect(() => {
    if (tool !== "eraser") return;
    const el = map.getContainer();
    map.dragging.disable();
    el.style.touchAction = "none";
    let active = false;
    let more = false;
    let prev: Point | null = null;
    const pointers = new Set<number>();

    const sweep = (p: Point) => {
      const { objects: objs, drawings: lns, zones: zns, onErase: drop } = state.current;
      const scale = Math.pow(2, map.getZoom());
      const rObj = 18 / scale;
      const rLine = 12 / scale;
      const a = prev ?? p;
      const n = Math.max(1, Math.ceil(Math.hypot(p.x - a.x, p.y - a.y) / rLine));
      const pts = Array.from({ length: n + 1 }, (_, i) => ({
        x: a.x + ((p.x - a.x) * i) / n,
        y: a.y + ((p.y - a.y) * i) / n,
      }));
      prev = p;

      const hitObjs = objs
        .filter((o) => pts.some((q) => Math.hypot(o.x - q.x, o.y - q.y) <= rObj))
        .map((o) => o.id);

      const hitLines = lns
        .filter((d) => {
          const hitR = rLine + (d.width ?? 3.5) / 2;
          for (const q of pts) {
            for (let i = 0; i < d.pts.length; i++) {
              if (Math.hypot(d.pts[i].x - q.x, d.pts[i].y - q.y) <= hitR) return true;
              if (i > 0 && segDist(q, d.pts[i - 1], d.pts[i]) <= hitR) return true;
            }
          }
          return false;
        })
        .map((d) => d.id);

      const hitZones = zns
        .filter((z) =>
          pts.some((q) => {
            if (isFire(z)) {
              if (z.kind === "sector") {
                const r = Math.hypot(z.b.x - z.a.x, z.b.y - z.a.y);
                if (Math.hypot(q.x - z.a.x, q.y - z.a.y) > r + rLine) return false;
                const d0 = Math.atan2(z.b.y - z.a.y, z.b.x - z.a.x);
                const d1 = Math.atan2(q.y - z.a.y, q.x - z.a.x);
                const diff = Math.abs(((((d1 - d0) * 180) / Math.PI + 540) % 360) - 180);
                return diff <= (z.w ?? 20) + 4;
              }
              const poly = z.pts ?? [];
              if (poly.length >= 3 && inPoly(q, poly)) return true;
              return poly.some((v, i) => segDist(q, v, poly[(i + 1) % poly.length]) <= rLine);
            }
            if (isCircle(z.kind)) {
              const r = Math.hypot(z.b.x - z.a.x, z.b.y - z.a.y);
              return Math.hypot(q.x - z.a.x, q.y - z.a.y) <= r + rLine;
            }
            if (z.kind === "carpet") {
              const poly = stripCorners(z.a, z.b, CARPET_WIDTH);
              return (
                inPoly(q, poly) ||
                poly.some((v, i) => segDist(q, v, poly[(i + 1) % poly.length]) <= rLine)
              );
            }
            const s = strikeOf(z);
            return segDist(q, z.a, z.b) <= rLine + 4 || segDist(q, s.a, s.b) <= s.kill + rLine;
          }),
        )
        .map((z) => z.id);

      if (hitObjs.length || hitLines.length || hitZones.length) {
        drop({ objs: hitObjs, lines: hitLines, zones: hitZones }, more);
        more = true;
      }
    };

    const down = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const target = e.target as HTMLElement | null;
      if (target?.closest(".leaflet-control, .leaflet-popup, .sel-anchor")) return;
      if (e.pointerType !== "mouse") {
        pointers.add(e.pointerId);
        if (pointers.size > 1) {
          active = false;
          prev = null;
          map.touchZoom.enable();
          return;
        }
      }
      e.preventDefault();
      e.stopPropagation();
      active = true;
      more = false;
      prev = null;
      map.touchZoom.disable();
      sweep(fromLatLng(map.mouseEventToLatLng(e)));
    };

    const move = (e: PointerEvent) => {
      if (!active || pointers.size > 1) return;
      sweep(fromLatLng(map.mouseEventToLatLng(e)));
    };

    const stop = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") pointers.delete(e.pointerId);
      active = false;
      prev = null;
      map.touchZoom.enable();
    };

    el.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    return () => {
      map.dragging.enable();
      map.touchZoom.enable();
      el.style.touchAction = "";
      el.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
  }, [tool, map]);

  return null;
}
