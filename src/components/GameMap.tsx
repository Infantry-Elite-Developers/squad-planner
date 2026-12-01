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
} from "react-leaflet";
import { CRS, DomEvent, canvas, type LeafletMouseEvent } from "leaflet";
import { PHONE, TOUCH } from "../touch";
import { fromLatLng, mapBounds, toLatLng, type Point } from "../map/coords";
import type { FireMode, Zone } from "../cmd";
import type { Drawing } from "../drawings";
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
import { bindMap } from "../png";
import { readPref, writePref } from "../prefs";
import { holdToMenu } from "../hold";
import PlayableMask from "./PlayableMask";
import Units from "./Units";
import tilesMeta from "../data/tiles.json";

const TILES = tilesMeta as Record<string, { minZ: number; maxZ: number }>;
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

function SelAnchor({
  objects,
  drawings,
  selected,
  below,
  children,
}: AnchorProps) {
  const map = useMap();
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const [off, setOff] = useState({ dx: 0, dy: 0 });
  useMapEvents({ move: tick, zoom: tick });
  useEffect(
    () =>
      onPreview(
        map,
        ({ ids, dx, dy, by }) =>
          !by &&
          setOff(
            ids.some((id) => selected.has(id)) ? { dx, dy } : { dx: 0, dy: 0 },
          ),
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
    <div
      ref={stop}
      className={below ? "sel-anchor below" : "sel-anchor"}
      style={{ left, top }}
    >
      {children}
    </div>,
    map.getContainer(),
  );
}

function FramePreview({ frames }: { frames: RefObject<Map<string, Frame>> }) {
  const map = useMap();
  useEffect(
    () =>
      onPreview(map, ({ ids, dx, dy }) =>
        shiftFrames(frames.current, new Set(ids), dx, dy),
      ),
    [map, frames],
  );
  return null;
}

function Hold() {
  const map = useMap();
  useEffect(() => (TOUCH ? holdToMenu(map.getContainer()) : undefined), [map]);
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

type View = [number, number, number];
const isView = (v: unknown): v is View =>
  Array.isArray(v) &&
  v.length === 3 &&
  v.every((n) => typeof n === "number" && Number.isFinite(n));
const views = (): Record<string, unknown> => {
  const v = readPref("views");
  return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
};

function Fit({
  width,
  height,
  id,
}: {
  width: number;
  height: number;
  id: string;
}) {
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
    const seen = views()[id];
    if (isView(seen)) {
      map.setView([seen[0], seen[1]], seen[2], { animate: false });
      return;
    }
    if (matchMedia(PHONE).matches) {
      map.setView(
        toLatLng(width / 2, height / 2),
        map.getBoundsZoom(mapBounds(width, height), true),
      );
      return;
    }
    const w = (s: string) =>
      document.querySelector<HTMLElement>(s)?.offsetWidth ?? 0;
    map.fitBounds(mapBounds(width, height), {
      paddingTopLeft: [w(".leftbar") + 24, 64],
      paddingBottomRight: [w(".sidebar") + 24, 12],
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
  side: Side;
  mvs: MoveClass[];
  brushColor?: string;
  brushWidth?: number;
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
  onAddZone: (z: Zone) => void;
  onEditZone: (z: Zone) => void;
  onRemoveZone: (id: string) => void;
  fireMode: FireMode;
  fireColor?: string;
  onRemoveDrawing: (id: string) => void;
  onEditDrawing: (id: string, patch: Partial<Drawing>) => void;
  onMoveDrawing: (id: string, dx: number, dy: number) => void;
  children?: ReactNode;
  selBar?: ReactNode;
};

type EventsProps = Pick<Props, "width" | "height" | "onCursor" | "onClick">;

function MapEvents({ width, height, onCursor, onClick }: EventsProps) {
  const inside = (p: Point) =>
    p.x >= 0 && p.y >= 0 && p.x < width && p.y < height;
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
    const dblclick = (e: LeafletMouseEvent) => {
      if (zooming || !map.doubleClickZoom.enabled()) return;
      const delta = map.options.zoomDelta ?? 0.5;
      const next = map.getZoom() + (e.originalEvent.shiftKey ? -delta : delta);
      map.setZoomAround(e.containerPoint, next, { animate: true });
    };
    el.addEventListener("pointerdown", down, true);
    el.addEventListener("pointerup", up, true);
    map.on("zoomstart", onZoomStart);
    map.on("zoomend", onZoomEnd);
    map.on("dblclick", dblclick);
    return () => {
      el.removeEventListener("pointerdown", down, true);
      el.removeEventListener("pointerup", up, true);
      map.off("zoomstart", onZoomStart);
      map.off("zoomend", onZoomEnd);
      map.off("dblclick", dblclick);
      if (reenable) map.dragging.enable();
    };
  }, [map]);
  return null;
}
const TYPING = new Set(["INPUT", "TEXTAREA", "SELECT"]);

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
      if (
        e.code !== "KeyW" &&
        e.code !== "KeyA" &&
        e.code !== "KeyS" &&
        e.code !== "KeyD"
      )
        return;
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
  side,
  mvs,
  brushColor,
  brushWidth,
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
  onAddZone,
  onEditZone,
  fireMode,
  fireColor,
  onRemoveZone,
  onRemoveDrawing,
  onEditDrawing,
  onMoveDrawing,
  children,
  selBar,
}: Props) {
  const bnd = mapBounds(width, height);
  const tile = TILES[mapId];
  const tbnd: [[number, number], [number, number]] = [
    [-height + 0.5, 0.5],
    [-0.5, width - 0.5],
  ];
  const renderer = useMemo(
    () => canvas({ padding: 0.5, tolerance: TOUCH ? 8 : 0 }),
    [],
  );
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
      maxBounds={[
        [-2 * height, -width],
        [height, 2 * width],
      ]}
      maxBoundsViscosity={0.8}
      minZoom={-4}
      maxZoom={2}
      zoomSnap={0.25}
      zoomDelta={0.5}
      inertia={false}
      doubleClickZoom={false}
      tapHold={false}
      boxZoom={false}
      attributionControl={false}
      style={{ height: "100%", width: "100%", background: "#0e0f12" }}
      wheelDebounceTime={30}
      wheelPxPerZoomLevel={60}
      bounceAtZoomLimits={false}
    >
      <DragTolerance />
      <MapControls />
      <Fit width={width} height={height} id={imageUrl} />
      <FramePreview frames={frames} />
      {tile ? (
        <TileLayer
          url={`/tiles/${mapId}/{z}/{x}/{y}.webp`}
          tileSize={256}
          noWrap
          bounds={tbnd}
          minZoom={-5}
          maxZoom={4}
          minNativeZoom={tile.minZ}
          maxNativeZoom={tile.maxZ}
          zoomOffset={TILE_OFFSET}
          keepBuffer={2}
          updateWhenZooming={false}
        />
      ) : (
        <ImageOverlay url={imageUrl} bounds={bnd} />
      )}
      <Capture />
      <Hold />
      <PlayableMask width={width} height={height} border={border} />
      {showGrid && <Grid width={width} height={height} />}
      {children}
      {selBar && (
        <SelAnchor
          objects={objects}
          drawings={drawings}
          selected={selected}
          below={selBelow}
        >
          {selBar}
        </SelAnchor>
      )}
      <CmdZones
        zones={zones}
        tool={tool}
        ability={cmdAbility}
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
      <Units
        drawings={drawings.filter(
          (d) => d.kind !== "strike" && d.kind !== "brush",
        )}
      />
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
      <BoxSelect
        tool={tool}
        objects={objects}
        lines={drawings}
        onSelect={onSelect}
      />
      <MapEvents
        width={width}
        height={height}
        onCursor={onCursor}
        onClick={onClick}
      />
    </MapContainer>
  );
}

export default memo(GameMap);
