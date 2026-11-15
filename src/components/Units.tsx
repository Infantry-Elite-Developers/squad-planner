import { memo } from "react";
import { Marker } from "react-leaflet";
import { divIcon, type DivIcon } from "leaflet";
import { toLatLng } from "../map/coords";
import { iconUrl } from "../objects";
import { pathLen, pointAt, startAt, type Drawing } from "../drawings";
import { fmtTime, moveInfo, type MoveClass } from "../speeds";
import { useSim } from "../sim";

const UNIT: Record<MoveClass, string> = {
  inf: "map_genericinfantry",
  logi: "map_truck_logistics",
  truck: "map_truck_transport",
  jeep: "map_jeep",
  moto: "map_motorcycle",
  wheel: "map_apc",
  track: "map_trackedifv",
  tank: "map_tank",
  heli: "map_transporthelo",
  boat: "T_map_boat_openturret",
};

const icons = new Map<string, DivIcon>();
const unitIcon = (url: string, deg: number, done: boolean, cd: number) => {
  const a = Math.round(deg / 5) * 5;
  const key = `${url}@${a}@${done}@${cd}`;
  if (!icons.has(key))
    icons.set(
      key,
      divIcon({
        className: done ? "sim-unit done" : cd ? "sim-unit wait" : "sim-unit",
        html:
          `<img src="${url}" style="transform: rotate(${a}deg)" alt="">` +
          (cd ? `<span class="cd">${fmtTime(cd)}</span>` : ""),
        iconSize: [30, 30],
      }),
    );
  return icons.get(key)!;
};

function Units({ drawings }: { drawings: Drawing[] }) {
  const { t, mount } = useSim();
  if (t === null) return null;
  return drawings.map((d) => {
    const mv = d.mv ?? "logi";
    const m = moveInfo(mv);
    const go = startAt(d, mount);
    const cd = t < go ? Math.ceil(go - t) : 0;
    const dist = (Math.max(0, t - go) * m.kmh) / 3.6;
    const p = pointAt(d.pts, dist);
    const done = dist >= pathLen(d.pts);
    return (
      <Marker
        key={d.id}
        position={toLatLng(p.x, p.y)}
        icon={unitIcon(iconUrl(UNIT[mv], d.side), mv === "inf" ? 0 : p.deg, done, cd)}
        interactive={false}
        zIndexOffset={1000}
      />
    );
  });
}

export default memo(Units);
