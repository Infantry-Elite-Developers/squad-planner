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
  Pane,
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
  type Bounds,
  type LayerEvent,
  type TileEvent,
} from "leaflet";
import { TOUCH } from "../touch";
import { fromLatLng, mapBounds, toLatLng, type Point } from "../map/coords";
import type { FireMode, Zone } from "../cmd";
import type { Drawing, Stroke } from "../drawings";
import { shiftFrames, type Frame } from "../frames";
import { onPreview } from "../drag";
import type { Placed, Side } from "../objects";
import type { MoveClass } from "../speeds";
import type { ToolId } from "../tools";
import BoxSelect from "./BoxSelect";
import CmdZones from "./CmdZones";
import Eraser from "./Eraser";
import FireZones from "./FireZones";
import Drawings from "./Drawings";
import Frames from "./Frames";
import Grid from "./Grid";
import { DragTolerance, Limits, MapControls } from "./MapControls";
import { Fit, MarkClear } from "./MapView";
import Objects from "./Objects";
import Pings, { type Ping } from "./Pings";
import { bindMap } from "../exportImage";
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

const TILE_WAITS = [1500, 4000, 10000, 30000];

function useTileRetry() {
  const lost = useRef(new Map<HTMLImageElement, { src: string; n: number; timer: number }>());
  useEffect(() => {
    const tiles = lost.current;
    const again = () => {
      for (const [img, t] of tiles) {
        clearTimeout(t.timer);
        if (!img.isConnected) {
          tiles.delete(img);
          continue;
        }
        t.n = 0;
        img.src = t.src;
      }
    };
    window.addEventListener("online", again);
    return () => {
      window.removeEventListener("online", again);
      for (const t of tiles.values()) clearTimeout(t.timer);
      tiles.clear();
    };
  }, []);
  return useMemo(
    () => ({
      tileload: (e: TileEvent) => lost.current.delete(e.tile),
      tileunload: (e: TileEvent) => {
        clearTimeout(lost.current.get(e.tile)?.timer);
        lost.current.delete(e.tile);
      },
      tileerror: (e: TileEvent) => {
        const img = e.tile;
        const t = lost.current.get(img) ?? { src: img.src, n: 0, timer: 0 };
        lost.current.set(img, t);
        const wait = TILE_WAITS[t.n++];
        if (!wait) return;
        clearTimeout(t.timer);
        t.timer = window.setTimeout(() => (img.src = t.src), wait);
      },
    }),
    [],
  );
}

function Tiles(props: TileLayerProps) {
  const shown = useShown();
  const retry = useTileRetry();
  const handlers = useMemo(() => ({ ...shown, ...retry }), [shown, retry]);
  return <TileLayer {...props} eventHandlers={handlers} />;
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
  dim: boolean;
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
  dim,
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
  const gridLines = useMemo(() => canvas({ pane: "gridPane", padding: 0.5 }), []);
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
      <Pane name="gridPane" style={{ zIndex: 350 }}>
        {showGrid && (
          <Grid
            grid100={grid100}
            grid33={grid33}
            height={height}
            width={width}
            renderer={gridLines}
          />
        )}
      </Pane>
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
        dim={dim}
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
