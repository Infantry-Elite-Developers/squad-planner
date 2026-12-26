import {
  memo,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import {
  MapContainer,
  ImageOverlay,
  TileLayer,
  useMap,
  useMapEvents,
  type ImageOverlayProps,
  type TileLayerProps,
} from "react-leaflet";
import {
  CRS,
  DomEvent,
  Renderer,
  canvas,
  latLngBounds,
  point,
  type Bounds,
  type LayerEvent,
  type ZoomAnimEvent,
} from "leaflet";
import { PHONE, TOUCH } from "../touch";
import { fromLatLng, mapBounds, toLatLng, type Point } from "../map/coords";
import {
  CARPET_WIDTH,
  isCircle,
  isFire,
  strikeOf,
  stripCorners,
  type FireMode,
  type Zone,
} from "../cmd";
import type { Drawing, Stroke } from "../drawings";
import { shiftFrames, type Frame } from "../frames";
import { onPreview } from "../drag";
import type { Placed, Side } from "../objects";
import type { MoveClass } from "../speeds";
import type { ToolId } from "../tools";
import BoxSelect from "./BoxSelect";
import CmdZones from "./CmdZones";
import FireZones from "./FireZones";
import Drawings from "./Drawings";
import Frames from "./Frames";
import Grid from "./Grid";
import Objects from "./Objects";
import Pings, { type Ping } from "./Pings";
import { bindMap } from "../exportImage";
import { readPref, writePref } from "../prefs";
import { holdToMenu } from "../hold";
import PlayableMask from "./PlayableMask";
import Units from "./Units";
import tilesMeta from "../data/tiles.json";
import { tileUrl, type TileInfo } from "../map/tiles";

const TILES = tilesMeta as Record<string, TileInfo>;
const TILE_OFFSET = 4;

type AnchorProps = {
  objects: Placed[];
  drawings: Drawing[];
  selected: Set<string>;
  below: boolean;
  children: ReactNode;
};

const stop = (el: HTMLDivElement | null) => {
  if (!el) return;
  DomEvent.disableClickPropagation(el);
  DomEvent.disableScrollPropagation(el);
};

function SelAnchor({ objects, drawings, selected, below, children }: AnchorProps) {
  const map = useMap();
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const [off, setOff] = useState({ dx: 0, dy: 0 });
  useMapEvents({ move: tick, zoom: tick });
  useEffect(
    () =>
      onPreview(
        map,
        ({ ids, dx, dy, by }) =>
          !by && setOff(ids.some((id) => selected.has(id)) ? { dx, dy } : { dx: 0, dy: 0 }),
      ),
    [map, selected],
  );
  const pts = [
    ...objects.filter((o) => selected.has(o.id)),
    ...drawings.filter((d) => selected.has(d.id)).flatMap((d) => d.pts),
  ];
  if (!pts.length) return null;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const y = below ? Math.max(...ys) : Math.min(...ys);
  const c = map.latLngToContainerPoint(
    toLatLng((Math.min(...xs) + Math.max(...xs)) / 2 + off.dx, y + off.dy),
  );
  const size = map.getSize();
  const left = Math.min(Math.max(c.x, 140), size.x - 140);
  const top = below ? Math.min(c.y + 24, size.y - 96) : Math.max(c.y - 24, 120);
  return createPortal(
    <div ref={stop} className={below ? "sel-anchor below" : "sel-anchor"} style={{ left, top }}>
      {children}
    </div>,
    map.getContainer(),
  );
}

function FramePreview({ frames }: { frames: RefObject<Map<string, Frame>> }) {
  const map = useMap();
  useEffect(
    () => onPreview(map, ({ ids, dx, dy }) => shiftFrames(frames.current, new Set(ids), dx, dy)),
    [map, frames],
  );
  return null;
}

function Hold() {
  const map = useMap();
  useEffect(() => (TOUCH ? holdToMenu(map.getContainer()) : undefined), [map]);
  return null;
}

const SHOW_MS = 4000;

function useShown() {
  const map = useMap();
  return useMemo(() => {
    const show = () => map.getContainer().closest(".stage")?.setAttribute("data-shown", "");
    return { load: show, error: show };
  }, [map]);
}

function Shown() {
  const { load } = useShown();
  useEffect(() => {
    const timer = setTimeout(load, SHOW_MS);
    return () => clearTimeout(timer);
  }, [load]);
  return null;
}

function Tiles(props: TileLayerProps) {
  return <TileLayer {...props} eventHandlers={useShown()} />;
}

function Picture(props: ImageOverlayProps) {
  return <ImageOverlay {...props} eventHandlers={useShown()} />;
}

type Drawn = { _bounds?: Bounds; _update: () => void };

function KeepDrawn() {
  const map = useMap();
  useEffect(() => {
    const drawn = new Set<Renderer>();
    map.eachLayer((l) => {
      if (l instanceof Renderer) drawn.add(l);
    });
    const added = (e: LayerEvent) => {
      if (e.layer instanceof Renderer) drawn.add(e.layer);
    };
    const removed = (e: LayerEvent) => {
      if (e.layer instanceof Renderer) drawn.delete(e.layer);
    };
    const moved = () => {
      const a = map.containerPointToLayerPoint([0, 0]);
      const b = map.containerPointToLayerPoint(map.getSize());
      for (const r of drawn) {
        const own = r as unknown as Drawn;
        if (own._bounds && !(own._bounds.contains(a) && own._bounds.contains(b))) own._update();
      }
    };
    map.on("layeradd", added);
    map.on("layerremove", removed);
    map.on("move", moved);
    return () => {
      map.off("layeradd", added);
      map.off("layerremove", removed);
      map.off("move", moved);
    };
  }, [map]);
  return null;
}

function Capture() {
  const map = useMap();
  useEffect(() => {
    bindMap(map);
    return () => bindMap(null);
  }, [map]);
  return null;
}

function MarkClear({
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

function Fit({ width, height, id }: { width: number; height: number; id: string }) {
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

type Props = {
  mapId: string;
  imageUrl: string;
  width: number;
  height: number;
  border?: [number, number][];
  showGrid: boolean;
  objects: Placed[];
  selected: Set<string>;
  groupNames: Record<number, string>;
  groupColors: Record<number, string>;
  drawings: Drawing[];
  pings: Ping[];
  grid100: boolean;
  grid33: boolean;
  side: Side;
  mvs: MoveClass[];
  brushColor?: string;
  brushWidth?: number;
  onStroke?: (s: Stroke | null) => void;
  tool: ToolId;
  onCursor: (p: Point | null) => void;
  onClick: (p: Point) => void;
  onMove: (id: string, p: Point) => void;
  onMoveGroup: (ids: string[], dx: number, dy: number) => void;
  dragIds: (id: string) => string[];
  onRotate: (id: string, angle: number) => void;
  onRemove: (id: string) => void;
  onSelect: (ids: string[], add: boolean) => void;
  onHover: (id: string | null) => void;
  onDraw: (d: Drawing) => void;
  zones: Zone[];
  cmdAbility: string;
  cmdSize: number;
  onAddZone: (z: Zone) => void;
  onEditZone: (z: Zone) => void;
  onRemoveZone: (id: string) => void;
  fireMode: FireMode;
  fireColor?: string;
  fireSize: number;
  fireAngle: number;
  onRemoveDrawing: (id: string) => void;
  onEditDrawing: (id: string, patch: Partial<Drawing>) => void;
  onMoveDrawing: (id: string, dx: number, dy: number) => void;
  onErase: (hits: { objs: string[]; lines: string[]; zones: string[] }, more: boolean) => void;
  children?: ReactNode;
  selBar?: ReactNode;
  mark?: RefObject<HTMLDivElement | null>;
};

type EventsProps = Pick<Props, "width" | "height" | "onCursor" | "onClick">;

function MapEvents({ width, height, onCursor, onClick }: EventsProps) {
  const inside = (p: Point) => p.x >= 0 && p.y >= 0 && p.x < width && p.y < height;
  useMapEvents({
    mousemove(e) {
      const p = fromLatLng(e.latlng);
      onCursor(inside(p) ? p : null);
    },
    mouseout: () => onCursor(null),
    click(e) {
      const p = fromLatLng(e.latlng);
      if (inside(p)) onClick(p);
    },
  });
  return null;
}

const DRAG_TOLERANCE = 6;
const DOUBLE_TOLERANCE = 14;
const DOUBLE_MS = 500;

function DragTolerance() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    let last = 0;
    let zooming = false;
    let reenable = false;
    const onZoomStart = () => {
      zooming = true;
      if (!map.dragging.enabled()) return;
      reenable = true;
      map.dragging.disable();
    };
    const onZoomEnd = () => {
      zooming = false;
      if (!reenable) return;
      reenable = false;
      map.dragging.enable();
    };
    const down = () => {
      const dbl = zooming || performance.now() - last < DOUBLE_MS;
      const d = (
        map.dragging as unknown as {
          _draggable?: { options: { clickTolerance: number } };
        }
      )._draggable;
      if (d) d.options.clickTolerance = dbl ? DOUBLE_TOLERANCE : DRAG_TOLERANCE;
    };
    const up = () => (last = performance.now());
    el.addEventListener("pointerdown", down, true);
    el.addEventListener("pointerup", up, true);
    map.on("zoomstart", onZoomStart);
    map.on("zoomend", onZoomEnd);
    return () => {
      el.removeEventListener("pointerdown", down, true);
      el.removeEventListener("pointerup", up, true);
      map.off("zoomstart", onZoomStart);
      map.off("zoomend", onZoomEnd);
      if (reenable) map.dragging.enable();
    };
  }, [map]);
  return null;
}
const TYPING = new Set(["INPUT", "TEXTAREA", "SELECT"]);

function Limits({ width, height }: { width: number; height: number }) {
  const map = useMap();
  useEffect(() => {
    const fit = () => {
      const size = map.getSize();
      const k = 2 ** -map.getMinZoom();
      const w = (s: string) =>
        matchMedia(PHONE).matches ? 0 : (document.querySelector<HTMLElement>(s)?.offsetWidth ?? 0);
      map.setMaxBounds([
        [
          Math.min(-2 * height, -height / 2 - size.y * k),
          Math.min(-width, width / 2 - (size.x - w(".sidebar")) * k),
        ],
        [
          Math.max(height, -height / 2 + size.y * k),
          Math.max(2 * width, width / 2 + (size.x - w(".leftbar")) * k),
        ],
      ]);
    };
    fit();
    const watch = new ResizeObserver(fit);
    for (const el of document.querySelectorAll(".leftbar, .sidebar")) watch.observe(el);
    map.on("resize", fit);
    return () => {
      watch.disconnect();
      map.off("resize", fit);
    };
  }, [map, width, height]);
  return null;
}

function MapControls() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const keys = new Set<string>();
    let shift = false;
    let raf = 0;
    let prev = 0;

    const step = (now: number) => {
      const dt = prev ? Math.min((now - prev) / 1000, 0.05) : 0;
      prev = now;
      let vx = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
      let vy = (keys.has("KeyS") ? 1 : 0) - (keys.has("KeyW") ? 1 : 0);
      if (vx && vy) {
        vx *= Math.SQRT1_2;
        vy *= Math.SQRT1_2;
      }
      if ((vx || vy) && dt > 0) {
        const speed = shift ? 1400 : 800;
        map.panBy([vx * speed * dt, vy * speed * dt], { animate: false });
      }
      if (keys.size) raf = requestAnimationFrame(step);
      else {
        raf = 0;
        prev = 0;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (TYPING.has(t.tagName) || t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      shift = e.shiftKey;
      if (e.code !== "KeyW" && e.code !== "KeyA" && e.code !== "KeyS" && e.code !== "KeyD") return;
      keys.add(e.code);
      if (!raf) raf = requestAnimationFrame(step);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      shift = e.shiftKey;
      keys.delete(e.code);
    };

    const clearKeys = () => {
      keys.clear();
      shift = false;
    };

    let panning = false;
    let lx = 0;
    let ly = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 1) return;
      e.preventDefault();
      e.stopPropagation();
      panning = true;
      lx = e.clientX;
      ly = e.clientY;
      el.style.cursor = "grabbing";
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!panning) return;
      const dx = e.clientX - lx;
      const dy = e.clientY - ly;
      lx = e.clientX;
      ly = e.clientY;
      map.panBy([-dx, -dy], { animate: false });
    };

    const stopPan = () => {
      if (!panning) return;
      panning = false;
      el.style.cursor = "";
    };

    const onAuxClick = (e: MouseEvent) => {
      if (e.button === 1) e.preventDefault();
    };

    el.addEventListener("pointerdown", onPointerDown, true);
    el.addEventListener("auxclick", onAuxClick, true);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", stopPan);
    window.addEventListener("pointercancel", stopPan);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clearKeys);

    return () => {
      if (raf) cancelAnimationFrame(raf);
      el.style.cursor = "";
      el.removeEventListener("pointerdown", onPointerDown, true);
      el.removeEventListener("auxclick", onAuxClick, true);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", stopPan);
      window.removeEventListener("pointercancel", stopPan);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clearKeys);
    };
  }, [map]);
  return null;
}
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

type EraserProps = {
  tool: ToolId;
  objects: Placed[];
  drawings: Drawing[];
  zones: Zone[];
  onErase: (hits: { objs: string[]; lines: string[]; zones: string[] }, more: boolean) => void;
};

function Eraser({ tool, objects, drawings, zones, onErase }: EraserProps) {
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
      const pts = prev ? [prev, p] : [p];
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
function GameMap({
  mapId,
  imageUrl,
  width,
  height,
  border,
  showGrid,
  objects,
  selected,
  groupNames,
  groupColors,
  drawings,
  pings,
  grid100,
  grid33,
  side,
  mvs,
  brushColor,
  brushWidth,
  onStroke,
  tool,
  onCursor,
  onClick,
  onMove,
  onMoveGroup,
  dragIds,
  onRotate,
  onRemove,
  onSelect,
  onHover,
  onDraw,
  zones,
  cmdAbility,
  cmdSize,
  fireSize,
  fireAngle,
  onAddZone,
  onEditZone,
  fireMode,
  fireColor,
  onRemoveZone,
  onRemoveDrawing,
  onEditDrawing,
  onMoveDrawing,
  onErase,
  children,
  selBar,
  mark,
}: Props) {
  const bnd = mapBounds(width, height);
  const tile = TILES[mapId];
  const tbnd: [[number, number], [number, number]] = [
    [-height + 0.5, 0.5],
    [-0.5, width - 0.5],
  ];
  const renderer = useMemo(() => canvas({ padding: 0.5, tolerance: TOUCH ? 8 : 0 }), []);
  const frames = useRef(new Map<string, Frame>());
  const selBelow =
    tool === "pan" &&
    selected.size === 1 &&
    drawings.some((d) => selected.has(d.id) && d.kind !== "brush");
  return (
    <MapContainer
      crs={CRS.Simple}
      renderer={renderer}
      bounds={bnd}
      maxBoundsViscosity={1}
      minZoom={-4}
      maxZoom={2}
      zoomSnap={0.25}
      zoomDelta={0.5}
      inertia={false}
      tapHold={false}
      boxZoom={false}
      attributionControl={false}
      style={{ height: "100%", width: "100%", background: "transparent" }}
      wheelDebounceTime={30}
      wheelPxPerZoomLevel={60}
      bounceAtZoomLimits={false}
    >
      <DragTolerance />
      <KeepDrawn />
      <Shown />
      <MapControls />
      <Eraser tool={tool} objects={objects} drawings={drawings} zones={zones} onErase={onErase} />
      <Limits width={width} height={height} />
      <Fit width={width} height={height} id={imageUrl} />
      <FramePreview frames={frames} />
      <ImageOverlay
        url="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
        className="map-base"
        pane="tilePane"
        zIndex={0}
        bounds={bnd}
      />
      {tile ? (
        <Tiles
          url={tileUrl(mapId, tile)}
          tileSize={256}
          noWrap
          bounds={tbnd}
          minZoom={-5}
          maxZoom={4}
          minNativeZoom={tile.minZ}
          maxNativeZoom={tile.maxZ}
          zoomOffset={TILE_OFFSET}
          keepBuffer={4}
          updateWhenZooming={false}
        />
      ) : (
        <Picture url={imageUrl} bounds={bnd} />
      )}
      <Capture />
      {mark && <MarkClear mark={mark} width={width} height={height} />}
      <Hold />
      <PlayableMask width={width} height={height} border={border} />
      {showGrid && <Grid grid100={grid100} grid33={grid33} height={height} width={width} />}
      {children}
      {selBar && (
        <SelAnchor objects={objects} drawings={drawings} selected={selected} below={selBelow}>
          {selBar}
        </SelAnchor>
      )}
      <CmdZones
        zones={zones}
        tool={tool}
        ability={cmdAbility}
        size={cmdSize}
        width={width}
        height={height}
        onAdd={onAddZone}
        onRemove={onRemoveZone}
      />
      <FireZones
        zones={zones}
        tool={tool}
        mode={fireMode}
        color={fireColor}
        size={fireSize}
        angle={fireAngle}
        width={width}
        height={height}
        onAdd={onAddZone}
        onEdit={onEditZone}
        onRemove={onRemoveZone}
      />
      <Drawings
        drawings={drawings}
        tool={tool}
        side={side}
        mvs={mvs}
        brushColor={brushColor}
        brushWidth={brushWidth}
        onStroke={onStroke}
        width={width}
        height={height}
        onDraw={onDraw}
        selected={selected}
        colors={groupColors}
        onRemove={onRemoveDrawing}
        onEdit={onEditDrawing}
        onSelect={onSelect}
        onMove={onMoveDrawing}
        dragIds={dragIds}
      />
      <Units drawings={drawings.filter((d) => d.kind !== "strike" && d.kind !== "brush")} />
      <Frames
        objects={objects}
        lines={drawings}
        selected={selected}
        names={groupNames}
        colors={groupColors}
        frames={frames}
      />
      <Objects
        objects={objects}
        selected={selected}
        colors={groupColors}
        tool={tool}
        onMove={onMove}
        onMoveGroup={onMoveGroup}
        dragIds={dragIds}
        onRotate={onRotate}
        onRemove={onRemove}
        onSelect={onSelect}
        onHover={onHover}
      />
      <Pings pings={pings} />
      <BoxSelect tool={tool} objects={objects} lines={drawings} onSelect={onSelect} />
      <MapEvents width={width} height={height} onCursor={onCursor} onClick={onClick} />
    </MapContainer>
  );
}

export default memo(GameMap);
