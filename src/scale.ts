import { useEffect, useState } from "react";
import type { Map as LeafletMap } from "leaflet";

export function useScale(map: LeafletMap) {
  const [zoom, setZoom] = useState(() => map.getZoom());
  useEffect(() => {
    const sync = () => setZoom(map.getZoom());
    sync();
    map.on("zoomend", sync);
    return () => void map.off("zoomend", sync);
  }, [map]);
  return map.getZoomScale(zoom, 0);
}
