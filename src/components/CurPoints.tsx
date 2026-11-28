import { Fragment, useMemo } from "react";
import { Circle, Marker, Polygon, Polyline } from "react-leaflet";
import { divIcon, type LatLngExpression } from "leaflet";
import type { CapturePoint, Layer } from "../data/types";
import type { Teams } from "../units";
import { toLatLng } from "../map/coords";
import { activePts, allPts, posNums, possibleLanes } from "../map/lanes";
import { outline, type Zones } from "../map/zones";

type Props = {
  points: CapturePoint[];
  layer: Layer;
  picked: number[];
  us: 0 | 1 | null;
  teams?: Teams;
  onToggle: (i: number) => void;
  onUs: (us: 0 | 1) => void;
  zones?: Zones;
};

const flagIcon = (num: string, name: string, cls: string) =>
  divIcon({
    className: "flag-icon",
    html: `<div class="flag ${cls}"><span class="num">${num}</span><span class="nm">${name}</span></div>`,
    iconSize: [26, 26],
  });

const mainIcon = (cls: string, faction: string) => {
  const tag = faction || "Main Base";
  const badge = faction
    ? `<img src="/factions/${faction}.webp" alt="${faction}" onerror="this.style.display='none';this.nextElementSibling.style.display=''" /><span style="display:none">M</span>`
    : `<span>M</span>`;
  return divIcon({
    className: "flag-icon",
    html: `<div class="mainpt ${cls}"><span class="sq">${badge}</span><span class="nm">${tag}</span></div>`,
    iconSize: [36, 36],
  });
};

export default function CurPoints({
  points,
  layer,
  picked,
  us,
  onToggle,
  onUs,
  zones,
  teams,
}: Props) {
  const shapes = useMemo(
    () =>
      new Map(
        allPts(layer)
          .filter((i) => zones?.[i])
          .map((i) => [i, outline(zones![i])]),
      ),
    [zones, layer],
  );
  const bases = useMemo(
    () =>
      ([0, 1] as const).map((i) => {
        const safe = zones?.[`m${i}:${layer.id}`];
        const lock = zones?.[`n${i}:${layer.id}`];
        return {
          safe: safe ? outline(safe) : null,
          lock: lock ? outline(lock) : null,
        };
      }),
    [zones, layer],
  );
  const lanes = possibleLanes(layer, picked);
  const act = activePts(lanes, picked);
  const nums = us === null ? null : posNums(lanes, act, us);
  const [m1, m2] = layer.mains;
  const pos = (i: number) => toLatLng(points[i].x, points[i].y);
  const canPick = layer.mode !== "AAS";
  const all = !canPick || us === null;
  const sure = new Set<number>();
  const only = (k: number, end: boolean) => {
    const s = new Set<number>();
    for (const ln of lanes) {
      const n = ln.clusters.length;
      const at = end ? n - 1 - k : k;
      if (at < 0 || at >= n) return null;
      for (const i of ln.clusters[at]) if (act.has(i)) s.add(i);
    }
    return s.size === 1 ? [...s][0] : null;
  };
  const head = (end: boolean) => {
    let d = 0;
    while (only(d, end) !== null) d++;
    return d;
  };
  const headA = head(false);
  const headB = head(true);
  const longest = Math.max(0, ...lanes.map((ln) => ln.clusters.length));
  for (let k = 0; k < longest; k++)
    for (const end of [false, true]) {
      const p = only(k, end);
      if (p !== null) sure.add(p);
    }
  const vis = new Set<number>();
  const lns: LatLngExpression[][] = [];
  for (const ln of lanes) {
    const ch = ln.clusters.map((cl) => cl.filter((i) => act.has(i)));
    const n = ch.length;
    ch.flat().forEach((i) => vis.add(i));
    for (const b of ch[0] ?? []) lns.push([toLatLng(...m1), pos(b)]);
    for (let k = 0; k < n - 1; ++k)
      if (k < headA || n - 2 - k < headB)
        for (const a of ch[k])
          for (const b of ch[k + 1]) lns.push([pos(a), pos(b)]);
    for (const a of ch[n - 1] ?? []) lns.push([pos(a), toLatLng(...m2)]);
  }
  const near = (i: number) => all || vis.has(i) || picked.includes(i);

  const mCls = (i: 0 | 1) => (us === null ? "none" : us === i ? "us" : "them");
  const tint = { none: "#c9ced6", us: "#1e9ce6", them: "#e3343b" };

  return (
    <>
      {bases.map((b, i) => {
        const color = tint[mCls(i as 0 | 1)];
        return (
          <Fragment key={`base${i}`}>
            {b.lock && (
              <Polygon
                positions={b.lock}
                interactive={false}
                pathOptions={{ color, weight: 1.5, opacity: 0.8, dashArray: "8 10", fill: false }}
              />
            )}
            {b.safe && (
              <Polygon
                positions={b.safe}
                interactive={false}
                pathOptions={{ color, weight: 2, opacity: 0.9, fillColor: color, fillOpacity: 0.08 }}
              />
            )}
          </Fragment>
        );
      })}
      <Polyline
        positions={lns}
        interactive={false}
        pathOptions={{
          color: "#0c0e11",
          weight: 4,
          opacity: 0.5,
          lineCap: "round",
        }}
      />
      <Polyline
        positions={lns}
        interactive={false}
        pathOptions={{
          color: "#e8e8e8",
          weight: 2,
          opacity: 0.6,
          lineCap: "round",
        }}
      />
      {allPts(layer)
        .filter(near)
        .map((idx) => {
          const p = points[idx];
          const pk = picked.includes(idx) || (canPick && sure.has(idx));
          const on = act.has(idx);
          const set = nums?.get(idx);
          const num = set ? [...set].sort((a, b) => a - b).join("/") : "";
          const cls = pk ? "pk" : on ? (canPick ? "" : "fixed") : "off";
          const style = {
            color: pk ? "#ffd24a" : "#ffffff",
            weight: pk ? 2.5 : 1.5,
            opacity: on ? 0.7 : 0.15,
            fillColor: pk ? "#ffd24a" : "#ffffff",
            fillOpacity: pk ? 0.18 : on ? 0.06 : 0.02,
          };
          const z = shapes.get(idx);
          return (
            <Fragment key={idx}>
              {z ? (
                <Polygon
                  positions={z}
                  interactive={false}
                  pathOptions={style}
                />
              ) : (
                <Circle
                  center={pos(idx)}
                  radius={p.r}
                  interactive={false}
                  pathOptions={style}
                />
              )}
              <Marker
                position={pos(idx)}
                icon={flagIcon(num, p.name, cls)}
                eventHandlers={{ click: () => canPick && on && onToggle(idx) }}
              />
            </Fragment>
          );
        })}
      <Marker
        position={toLatLng(...m1)}
        icon={mainIcon(mCls(0), teams?.blue.faction ?? "")}
        eventHandlers={{ click: () => onUs(0) }}
      />
      <Marker
        position={toLatLng(...m2)}
        icon={mainIcon(mCls(1), teams?.red.faction ?? "")}
        eventHandlers={{ click: () => onUs(1) }}
      />
    </>
  );
}
