import { memo } from "react";
import { MapContainer, ImageOverlay, useMapEvents } from "react-leaflet";
import { CRS } from "leaflet";
import { fromLatLng, mapBounds, type Point } from "../map/coords";
import Grid from "./Grid";

type Props = {
  image_url: string;
  width: number;
  height: number;
  showGrid: boolean;
  onCursor: (p: Point | null) => void;
};

type CursorProps = Pick<Props, "width" | "height" | "onCursor">;

function Cursor({ width, height, onCursor }: CursorProps) {
  useMapEvents({
    mousemove(e) {
      const p = fromLatLng(e.latlng);
      const inside = p.x >= 0 && p.y >= 0 && p.x < width && p.y < height;
      onCursor(inside ? p : null);
    },
    mouseout: () => onCursor(null),
  });
  return null;
}

function GameMap({ image_url, width, height, showGrid, onCursor }: Props) {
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
      <Cursor width={width} height={height} onCursor={onCursor} />
    </MapContainer>
  );
}

export default memo(GameMap);
