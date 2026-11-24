import { memo } from "react";
import { Marker } from "react-leaflet";
import { divIcon, type DivIcon } from "leaflet";
import { toLatLng } from "../map/coords";
import { iconUrl } from "../objects";
import {
  arriveAt,
  lineMoves,
  pathLen,
  pointAt,
  startAt,
  type Drawing,
} from "../drawings";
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
const unitIcon = (
  url: string,
  deg: number,
  done: boolean,
  cd: number,
  etaStr: string,
) => {
  const a = Math.round(deg / 5) * 5;
  const key = `${url}@${a}@${done}@${cd}@${etaStr}`;
  if (!icons.has(key))
    icons.set(
      key,
      divIcon({
        className: done ? "sim-unit done" : cd ? "sim-unit wait" : "sim-unit",
        html:
          `<span class="eta">${etaStr}</span>` +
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
  return drawings.flatMap((d) => {
    const mvs = lineMoves(d);
    const len = pathLen(d.pts);
    return mvs.map((mv, i) => {
      const m = moveInfo(mv);
      const go = startAt(d, mount, mv);
      const end = arriveAt(d, mount, mv);
      const cd = t < go ? Math.ceil(go - t) : 0;
      const raw = (Math.max(0, t - go) * m.kmh) / 3.6;
      const dup = mvs.slice(0, i).filter((x) => {
        const y = moveInfo(x);
        return y.kmh === m.kmh && y.start === m.start;
      }).length;
      const dist = dup ? Math.max(0, Math.min(len, raw) - dup * 28) : raw;
      const p = pointAt(d.pts, dist);
      const done = raw >= len;
      return (
        <Marker
          key={`${d.id}:${mv}`}
          position={toLatLng(p.x, p.y)}
          icon={unitIcon(
            iconUrl(UNIT[mv], d.side),
            mv === "inf" ? 0 : p.deg,
            done,
            cd,
            fmtTime(end),
          )}
          interactive={false}
          zIndexOffset={1000 - i}
        />
      );
    });
  });
}

export default memo(Units);
