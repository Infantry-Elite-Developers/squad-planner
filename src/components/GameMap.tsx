import { memo, type ReactNode } from "react";
import { MapContainer, ImageOverlay, useMapEvents } from "react-leaflet";
import { CRS } from "leaflet";
import { fromLatLng, mapBounds, type Point } from "../map/coords";
import type { Drawing } from "../drawings";
import type { Placed, Side } from "../objects";
import type { MoveClass } from "../speeds";
import type { ToolId } from "../tools";
import Drawings from "./Drawings";
import Grid from "./Grid";
import Objects from "./Objects";
import Units from "./Units";

type Props = {
  imageUrl: string;
  width: number;
  height: number;
  showGrid: boolean;
  objects: Placed[];
  drawings: Drawing[];
  side: Side;
  mv: MoveClass;
  tool: ToolId;
  onCursor: (p: Point | null) => void;
  onClick: (p: Point) => void;
  onMove: (id: string, p: Point) => void;
  onRotate: (id: string, angle: number) => void;
  onRemove: (id: string) => void;
  onHover: (id: string | null) => void;
  onDraw: (d: Drawing) => void;
  onRemoveDrawing: (id: string) => void;
  onEditDrawing: (id: string, patch: Partial<Drawing>) => void;
  children?: ReactNode;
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

function GameMap({
  imageUrl,
  width,
  height,
  showGrid,
  objects,
  drawings,
  side,
  mv,
  tool,
  onCursor,
  onClick,
  onMove,
  onRotate,
  onRemove,
  onHover,
  onDraw,
  onRemoveDrawing,
  onEditDrawing,
  children,
}: Props) {
  const bnd = mapBounds(width, height);
  return (
    <MapContainer
      crs={CRS.Simple}
      bounds={bnd}
      maxBounds={bnd}
      maxBoundsViscosity={0.8}
      minZoom={-4}
      maxZoom={2}
      zoomSnap={0.25}
      zoomDelta={0.5}
      boxZoom={false}
      attributionControl={false}
      style={{ height: "100%", width: "100%", background: "#0e0f12" }}
    >
      <ImageOverlay url={imageUrl} bounds={bnd} />
      {showGrid && <Grid width={width} height={height} />}
      {children}
      <Drawings
        drawings={drawings}
        tool={tool}
        side={side}
        mv={mv}
        onDraw={onDraw}
        onRemove={onRemoveDrawing}
        onEdit={onEditDrawing}
      />
      <Units drawings={drawings} />
      <Objects
        objects={objects}
        tool={tool}
        onMove={onMove}
        onRotate={onRotate}
        onRemove={onRemove}
        onHover={onHover}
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
