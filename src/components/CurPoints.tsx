import { Circle, Polyline, Tooltip } from "react-leaflet";
import type { LatLngExpression } from "leaflet";
import type { CapturePoint, Layer } from "../data/types";
import { toLatLng } from "../map/coords";
import { activePts, possibleLanes } from "../map/lanes";

const MAIN_R = 150;

type Props = {
  points: CapturePoint[];
  layer: Layer;
  picked: number[];
  onToggle: (i: number) => void;
};

export default function CurPoints({ points, layer, picked, onToggle }: Props) {
  const lanes = possibleLanes(layer, picked);
  const act = activePts(lanes, picked);
  const [m1, m2] = layer.mains;
  const pos = (i: number) => toLatLng(points[i].x, points[i].y);

  const cNums = new Map<number, number>();
  for (const ln of layer.lanes)
    ln.clusters.forEach((cl, ci) => {
      for (const idx of cl) if (!cNums.has(idx)) cNums.set(idx, ci + 1);
    });

  const lns: LatLngExpression[][] = [];
  for (const ln of lanes) {
    const ch = ln.clusters.map((cl) => cl.filter((i) => act.has(i)));
    for (const b of ch[0] ?? []) lns.push([toLatLng(...m1), pos(b)]);
    for (let k = 0; k < ch.length - 1; ++k)
      for (const a of ch[k])
        for (const b of ch[k + 1]) lns.push([pos(a), pos(b)]);
    for (const a of ch[ch.length - 1] ?? [])
      lns.push([pos(a), toLatLng(...m2)]);
  }

  return (
    <>
      <Polyline
        positions={lns}
        pathOptions={{
          color: "#ffd24a",
          weight: 1.5,
          opacity: 0.7,
          dashArray: "6 6",
        }}
      />
      {[...cNums].map(([idx, num]) => {
        const p = points[idx];
        const pk = picked.includes(idx);
        const on = act.has(idx);
        return (
          <Circle
            key={idx}
            center={pos(idx)}
            radius={p.r}
            pathOptions={{
              color: pk ? "#ffd24a" : "#fff",
              weight: pk ? 3 : 1.5,
              opacity: on ? 1 : 0.25,
              fillOpacity: pk ? 0.35 : on ? 0.15 : 0.05,
            }}
            eventHandlers={{ click: () => on && onToggle(idx) }}
          >
            {on && (
              <Tooltip permanent direction="top">
                {`${num} · ${p.name}`}
              </Tooltip>
            )}
          </Circle>
        );
      })}
      <Circle
        center={toLatLng(...m1)}
        radius={MAIN_R}
        pathOptions={{ color: "#1e9ce6", fillOpacity: 0.3 }}
      >
        <Tooltip permanent direction="top">
          Main 1
        </Tooltip>
      </Circle>
      <Circle
        center={toLatLng(...m2)}
        radius={MAIN_R}
        pathOptions={{ color: "#e3343b", fillOpacity: 0.3 }}
      >
        <Tooltip permanent direction="top">
          Main 2
        </Tooltip>
      </Circle>
    </>
  );
}
