import type { ReactNode } from "react";
import { MapContainer, ImageOverlay } from "react-leaflet";
import { CRS } from "leaflet";
import { mapBounds } from "../map/coords";
import Grid from "./Grid";

type Props = {
  imageUrl: string;
  width: number;
  height: number;
  children?: ReactNode;
};

export default function GameMap({ imageUrl, width, height, children }: Props) {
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
      attributionControl={false}
      style={{ height: "100%", width: "100%", background: "#0e0f12" }}
    >
      <ImageOverlay url={imageUrl} bounds={bnd} />
      <Grid width={width} height={height} />
      {children}
    </MapContainer>
  );
}
