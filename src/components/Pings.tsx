import { memo } from "react";
import { Marker } from "react-leaflet";
import { divIcon } from "leaflet";
import { toLatLng, type Point } from "../map/coords";

export type Ping = Point & { id: string; color: string };

export const PING_LIFE = 8000; // как ping-fade в index.css

const icons = new Map<string, ReturnType<typeof divIcon>>();
const icon = (color: string) => {
  if (!icons.has(color))
    icons.set(color, divIcon({ className: "ping", html: `<i style="--c:${color}"></i>`, iconSize: [26, 26] }));
  return icons.get(color)!;
};

function Pings({ pings }: { pings: Ping[] }) {
  return pings.map((p) => (
    <Marker
      key={p.id}
      position={toLatLng(p.x, p.y)}
      icon={icon(p.color)}
      interactive={false}
      keyboard={false}
    />
  ));
}

export default memo(Pings);
