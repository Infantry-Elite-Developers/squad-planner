import { memo } from "react";
import { MapContainer, ImageOverlay, useMapEvents } from "react-leaflet";
import { CRS } from "leaflet";
import { fromLatLng, mapBounds, type Point } from "../map/coords";
import type { Placed } from "../objects";
import type { ToolId } from "../tools";
import Grid from "./Grid";
import Objects from "./Objects";

type Props = {
  image_url: string;
  width: number;
  height: number;
  showGrid: boolean;
  objects: Placed[];
  tool: ToolId;
  onCursor: (p: Point | null) => void;
  onClick: (p: Point) => void;
  onMove: (id: string, p: Point) => void;
  onRemove: (id: string) => void;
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
  image_url,
  width,
  height,
  showGrid,
  objects,
  tool,
  onCursor,
  onClick,
  onMove,
  onRemove,
}: Props) {
  return (
    <MapContainer
      crs={CRS.Simple}
      bounds={mapBounds(width, height)}
      maxBounds={mapBounds(width, height)}
      maxBoundsViscosity={0.8}
      minZoom={-4}
      maxZoom={2}
      zoomSnap={0.25}
      zoomDelta={0.5}
      attributionControl={false}
      style={{ height: "100%", width: "100%", background: "#0e0f12" }}
    >
      <ImageOverlay url={image_url} bounds={mapBounds(width, height)} />
      {showGrid && <Grid width={width} height={height} />}
      <Objects
        objects={objects}
        tool={tool}
        onMove={onMove}
        onRemove={onRemove}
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
