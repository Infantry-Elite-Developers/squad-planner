import { useEffect, type RefObject } from "react";
import { useMap } from "react-leaflet";
import { latLngBounds, point, type ZoomAnimEvent } from "leaflet";
import { mapBounds, toLatLng } from "../map/coords";
import { readPref, writePref } from "../prefs";
import { PHONE } from "../touch";

export function MarkClear({
  mark,
  width,
  height,
}: {
  mark: RefObject<HTMLDivElement | null>;
  width: number;
  height: number;
}) {
  const map = useMap();
  useEffect(() => {
    const el = mark.current;
    if (!el) return;
    let box = map.getContainer().getBoundingClientRect();
    let parts: DOMRect[] = [];
    const check = (center = map.getCenter(), zoom = map.getZoom()) => {
      const mid = map.project(center, zoom).subtract(map.getSize().divideBy(2));
      const a = map.project([-height, 0], zoom).subtract(mid);
      const b = map.project([0, width], zoom).subtract(mid);
      const clear = parts.every(
        (r) =>
          r.right <= box.left + a.x ||
          r.left >= box.left + b.x ||
          r.bottom <= box.top + b.y ||
          r.top >= box.top + a.y,
      );
      el.classList.toggle("clear", clear);
    };
    const measure = () => {
      box = map.getContainer().getBoundingClientRect();
      parts = [...el.children].map((c) => c.getBoundingClientRect());
      check();
    };
    const moved = () => check();
    const zooming = (e: ZoomAnimEvent) => check(e.center, e.zoom);
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    for (const c of el.children) watch.observe(c);
    map.on("move zoom", moved);
    map.on("resize", measure);
    map.on("zoomanim", zooming);
    return () => {
      watch.disconnect();
      map.off("move zoom", moved);
      map.off("resize", measure);
      map.off("zoomanim", zooming);
    };
  }, [map, mark, width, height]);
  return null;
}

type View = [number, number, number];
const isView = (v: unknown): v is View =>
  Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === "number" && Number.isFinite(n));
const views = (): Record<string, unknown> => {
  const v = readPref("views");
  return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
};

export function Fit({ width, height, id }: { width: number; height: number; id: string }) {
  const map = useMap();
  useEffect(() => {
    const keep = () => {
      const c = map.getCenter();
      const v: View = [Math.round(c.lat), Math.round(c.lng), map.getZoom()];
      writePref("views", { ...views(), [id]: v });
    };
    map.on("moveend", keep);
    return () => {
      map.off("moveend", keep);
    };
  }, [map, id]);
  useEffect(() => {
    const measure = () => {
      const w = (s: string) => document.querySelector<HTMLElement>(s)?.offsetWidth ?? 0;
      const panels = w(".leftbar") + w(".sidebar");
      const bounds = latLngBounds(mapBounds(width, height) as [number, number][]);
      const zoom = map.getBoundsZoom(bounds, false, point(panels + 48, 48));
      const shown =
        map.project(bounds.getNorthEast(), zoom).x - map.project(bounds.getSouthWest(), zoom).x;
      const side = Math.max(0, Math.floor((map.getSize().x - panels - shown) / 2));
      map
        .getContainer()
        .closest<HTMLElement>(".stage")
        ?.style.setProperty("--map-side", `${side}px`);
    };
    measure();
    map.on("resize", measure);
    return () => {
      map.off("resize", measure);
    };
  }, [map, width, height]);
  useEffect(() => {
    const seen = views()[id];
    if (isView(seen)) {
      map.setView([seen[0], seen[1]], seen[2], { animate: false });
      return;
    }
    if (matchMedia(PHONE).matches) {
      map.setView(
        toLatLng(width / 2, height / 2),
        map.getBoundsZoom(mapBounds(width, height), true),
        { animate: false },
      );
      return;
    }
    const w = (s: string) => document.querySelector<HTMLElement>(s)?.offsetWidth ?? 0;
    map.fitBounds(mapBounds(width, height), {
      paddingTopLeft: [w(".leftbar") + 24, 24],
      paddingBottomRight: [w(".sidebar") + 24, 24],
      animate: false,
    });
  }, [map, width, height, id]);
  return null;
}
