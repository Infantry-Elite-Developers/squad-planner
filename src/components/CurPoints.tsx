import { Fragment, useMemo } from "react";
import { Circle, Marker, Polygon, Polyline } from "react-leaflet";
import { divIcon, type LatLngExpression } from "leaflet";
import type { CapturePoint, Layer } from "../data/types";
import type { Teams } from "../units";
import { toLatLng } from "../map/coords";
import { allPts } from "../map/lanes";
import { odds, randomized, solve } from "../map/solver";
import { apart, around, center, outline, rim, within, type Zones } from "../map/shapes";
import { tr } from "../i18n";
import { Caches, Hexes } from "./ModeShapes";

type Props = {
  points: CapturePoint[];
  layer: Layer;
  picked: number[];
  us: 0 | 1 | null;
  own?: Record<string, number>;
  onHex?: (n: number) => void;
  teams?: Teams;
  onToggle: (i: number) => void;
  onUs: (us: 0 | 1) => void;
  zones?: Zones;
  edge: [number, number][];
};

const percent = (p: number) => (p < 0.01 ? "<1%" : `${Math.round(p * 100)}%`);

const flagIcon = (num: string, name: string, cls: string, chance = "", hint = "") =>
  divIcon({
    className: "flag-icon",
    html: `<div class="flag ${cls}"${hint && ` title="${hint}"`}><span class="num">${num}</span><span class="nm">${name}${chance && `<b>${chance.replace("<", "&lt;")}</b>`}</span></div>`,
    iconSize: [26, 26],
  });

const mainIcon = (cls: string, faction: string) => {
  const el = document.createElement("div");
  el.className = `mainpt ${cls}${faction ? " fl" : ""}`;
  el.innerHTML = '<span class="sq"><span>M</span></span><span class="nm"></span>';
  el.querySelector(".nm")!.textContent = faction || "Main Base";
  if (faction) {
    const letter = el.querySelector<HTMLElement>(".sq span")!;
    const img = document.createElement("img");
    img.src = `/factions/${encodeURIComponent(faction)}.webp`;
    img.alt = faction;
    letter.style.display = "none";
    img.onerror = () => {
      img.style.display = "none";
      letter.style.display = "";
    };
    letter.before(img);
  }
  return divIcon({
    className: "flag-icon",
    html: el,
    iconSize: faction ? [52, 28] : [36, 36],
  });
};

const partIcon = (cls: string) =>
  divIcon({
    className: "flag-icon",
    html: `<div class="main-part ${cls}" title="${tr("Часть мейна")}">M</div>`,
    iconSize: [22, 22],
  });

export default function CurPoints({
  points,
  layer,
  picked,
  us,
  onToggle,
  onUs,
  zones,
  edge,
  teams,
  own,
  onHex,
}: Props) {
  const shapes = useMemo(
    () =>
      new Map(
        allPts(layer)
          .map((i) => [i, zones?.[`${layer.id}:${i}`] ?? zones?.[i]] as const)
          .filter(([, z]) => z)
          .map(([i, z]) => [i, outline(z!)]),
      ),
    [zones, layer],
  );
  const bases = useMemo(
    () =>
      ([0, 1] as const).map((i) => {
        const safe = zones?.[`m${i}:${layer.id}`];
        const lock = zones?.[`n${i}:${layer.id}`];
        const body = safe ? within(safe, edge) : null;
        return {
          safe: body,
          line: body ? rim(body, edge) : [],
          band: lock && safe ? around(lock, safe, edge) : null,
          limit: lock ? rim(within(lock, edge), edge) : [],
          parts: safe ? apart(safe, layer.mains[i], edge) : [],
        };
      }),
    [zones, layer, edge],
  );
  const [m1, m2] = layer.mains;
  const centers = useMemo(
    () =>
      new Map([...shapes].map(([i, z]) => [i, center(z, [-points[i].y, points[i].x])] as const)),
    [shapes, points],
  );
  const pos = (i: number) => centers.get(i) ?? toLatLng(points[i].x, points[i].y);
  const rnd = randomized(layer);
  const side = us ?? 0;
  const res = useMemo(() => solve(layer, picked, side), [layer, picked, side]);
  const chances = useMemo(
    () => (layer.mode === "RAAS" ? odds(layer, res, side) : null),
    [layer, res, side],
  );
  const home = side === 0 ? m1 : m2;
  const far = side === 0 ? m2 : m1;
  const chain = [...res.steps]
    .filter(([id, st]) => !rnd || (res.pinned.has(id) && st.size === 1))
    .map(([id, st]) => ({ step: Math.min(...st), at: pos(id) }))
    .sort((a, b) => a.step - b.step);
  const lns: LatLngExpression[][] = [];
  if (chain.length) {
    const full = [{ step: 0, at: toLatLng(...home) }, ...chain];
    if (chain.some((c) => c.step === res.last))
      full.push({ step: res.last + 1, at: toLatLng(...far) });
    let run: LatLngExpression[] = [];
    full.forEach((c, k) => {
      if (k && c.step !== full[k - 1].step + 1) {
        if (run.length > 1) lns.push(run);
        run = [];
      }
      run.push(c.at);
    });
    if (run.length > 1) lns.push(run);
  }

  const mCls = (i: 0 | 1) => (us === null ? "none" : us === i ? "us" : "them");
  const tint = { none: "#c9ced6", us: "#1e9ce6", them: "#e3343b" };

  return (
    <>
      {layer.hex && <Hexes hex={layer.hex} us={us} own={own} onHex={onHex} />}
      {layer.phases && <Caches phases={layer.phases} />}
      {bases.map((b, i) => {
        const color = tint[mCls(i as 0 | 1)];
        return (
          <Fragment key={`base${i}`}>
            {b.band && (
              <Polygon
                positions={b.band}
                interactive={false}
                pathOptions={{ stroke: false, fillColor: color, fillOpacity: 0.1 }}
              />
            )}
            <Polyline
              positions={b.limit}
              interactive={false}
              pathOptions={{ color, weight: 1, opacity: 0.6 }}
            />
            {b.safe && (
              <Polygon
                positions={b.safe}
                interactive={false}
                pathOptions={{ stroke: false, fillColor: color, fillOpacity: 0.22 }}
              />
            )}
            <Polyline
              positions={b.line}
              interactive={false}
              pathOptions={{ color: "#0c0e11", weight: 4.5, opacity: 0.55 }}
            />
            <Polyline
              positions={b.line}
              interactive={false}
              pathOptions={{ color, weight: 2, opacity: 1 }}
            />
            {b.parts.map((at, k) => (
              <Marker
                key={k}
                position={toLatLng(...at)}
                icon={partIcon(mCls(i as 0 | 1))}
                eventHandlers={{ click: () => onUs(i as 0 | 1) }}
              />
            ))}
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
      {[...res.steps].map(([idx, st]) => {
        const p = points[idx];
        const pk = rnd && res.pinned.has(idx);
        const next = rnd && !pk && st.has(res.next);
        const num = [...st].sort((a, b) => a - b).join("/");
        const cls = !rnd ? "fixed" : pk ? "pk" : next ? "next" : "";
        const odd = pk ? undefined : chances?.get(idx);
        const hint = next ? tr("Шанс, что эта точка следующая") : tr("Шанс, что эта точка выпадет");
        const style = {
          color: pk ? "#ffd24a" : "#ffffff",
          weight: pk ? 2.5 : 1.5,
          opacity: pk || next || !rnd ? 0.7 : 0.4,
          fillColor: pk ? "#ffd24a" : "#ffffff",
          fillOpacity: pk ? 0.18 : next ? 0.08 : 0.04,
        };
        const z = shapes.get(idx);
        return (
          <Fragment key={idx}>
            {z ? (
              <Polygon positions={z} interactive={false} pathOptions={style} />
            ) : (
              <Circle center={pos(idx)} radius={p.r} interactive={false} pathOptions={style} />
            )}
            <Marker
              position={pos(idx)}
              icon={
                odd === undefined
                  ? flagIcon(num, p.name, cls)
                  : flagIcon(num, p.name, cls, percent(odd), hint)
              }
              eventHandlers={{ click: () => rnd && onToggle(idx) }}
            />
          </Fragment>
        );
      })}
      <Marker
        position={toLatLng(...m1)}
        icon={mainIcon(mCls(0), (us === 1 ? teams?.red.faction : teams?.blue.faction) ?? "")}
        eventHandlers={{ click: () => onUs(0) }}
      />
      <Marker
        position={toLatLng(...m2)}
        icon={mainIcon(mCls(1), (us === 1 ? teams?.blue.faction : teams?.red.faction) ?? "")}
        eventHandlers={{ click: () => onUs(1) }}
      />
    </>
  );
}
