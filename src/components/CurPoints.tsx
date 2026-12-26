import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Circle, Marker, Polygon, Polyline, useMap, useMapEvents } from "react-leaflet";
import { DomUtil, divIcon, type LatLngExpression, type PathOptions } from "leaflet";
import type { CapturePoint, Layer } from "../data/types";
import type { Teams } from "../units";
import { toLatLng } from "../map/coords";
import { inkOf, readable, ringOf, spread } from "../map/flags";
import { allPts } from "../map/lanes";
import { click, odds, randomized, solve } from "../map/solver";
import { apart, around, center, outline, rim, within, type Zones } from "../map/shapes";
import { tr } from "../i18n";
import { TOUCH } from "../touch";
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

const flagIcon = (
  steps: number[],
  name: string,
  cls: string,
  chance = "",
  hint = "",
  dim = false,
) =>
  divIcon({
    className: dim ? "flag-icon dim" : "flag-icon",
    html: `<div class="flag ${cls}" style="--ink:${inkOf(steps[0])};--ring:${ringOf(steps)}"${hint && ` title="${hint}"`}><span class="num">${steps.join("/")}</span><span class="nm">${name}${chance && `<b>${chance.replaceAll("<", "&lt;")}</b>`}</span></div>`,
    iconSize: [26, 26],
  });

type FlagProps = {
  at: LatLngExpression;
  zone?: ReturnType<typeof outline>;
  radius: number;
  steps: string;
  name: string;
  cls: string;
  chance?: string;
  hint?: string;
  dim?: boolean;
  onAim: (on: boolean) => void;
  onClick: () => void;
};

const AIM = 120;
const HALO: PathOptions = { color: "#0c0e11", opacity: 0.45, fill: false };

function Flag({
  at,
  zone,
  radius,
  steps,
  name,
  cls,
  chance,
  hint,
  dim,
  onAim,
  onClick,
}: FlagProps) {
  const [over, setOver] = useState(false);
  const icon = useMemo(
    () => flagIcon(steps.split("/").map(Number), name, cls, chance, hint, dim),
    [steps, name, cls, chance, hint, dim],
  );
  const ink = cls === "fixed" ? "#ffffff" : inkOf(parseInt(steps));
  const weight = over ? 5 : cls === "pk" ? 3 : 2;
  const line: PathOptions = {
    color: ink,
    weight,
    opacity: dim ? 0.15 : over || cls ? 1 : 0.7,
    fillColor: ink,
    fillOpacity: dim ? 0.02 : over ? 0.3 : cls === "pk" ? 0.25 : 0.1,
  };
  const edge = { ...HALO, weight: weight + 2.5, opacity: dim ? 0.1 : HALO.opacity };
  return (
    <>
      {[edge, line].map((o, i) =>
        zone ? (
          <Polygon key={i} positions={zone} smoothFactor={0} interactive={false} pathOptions={o} />
        ) : (
          <Circle key={i} center={at} radius={radius} interactive={false} pathOptions={o} />
        ),
      )}
      <Marker
        position={at}
        icon={icon}
        riseOnHover
        eventHandlers={{
          click: onClick,
          mouseover: (e) => {
            if (TOUCH) return;
            setOver(true);
            if (!e.originalEvent.buttons) onAim(true);
          },
          mouseout: () => {
            setOver(false);
            onAim(false);
          },
        }}
      />
    </>
  );
}

const rankOf = (el: Element) =>
  el.matches(".mainpt, .pk, .fixed") ? 0 : el.matches(".dim > *") ? 3 : el.matches(".next") ? 1 : 2;

function Names() {
  const map = useMap();
  const frame = useRef(0);
  const run = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const signs = [
        ...map.getPane("markerPane")!.querySelectorAll<HTMLElement>(".flag-icon > .flag, .mainpt"),
      ].flatMap((el) => {
        const nm = el.querySelector<HTMLElement>(".nm");
        if (!nm) return [];
        const p = DomUtil.getPosition(el.parentElement!);
        const pin = el.querySelector<HTMLElement>(".num") ?? el;
        const [w, h] = [pin.offsetWidth, pin.offsetHeight];
        return [
          {
            el,
            rank: rankOf(el),
            pin: { x: p.x - w / 2, y: p.y - h / 2, w, h },
            text: {
              x: p.x - nm.offsetWidth / 2,
              y: p.y + h / 2 + 4,
              w: nm.offsetWidth,
              h: nm.offsetHeight,
            },
          },
        ];
      });
      spread(signs).forEach(({ x, y }, i) => {
        const { el, pin, text } = signs[i];
        el.parentElement!.style.translate = x || y ? `${x}px ${y}px` : "";
        pin.x += x;
        pin.y += y;
        text.x += x;
        text.y += y;
      });
      const shown = readable(signs);
      for (const s of signs) s.el.classList.toggle("tight", s.rank > 0 && !shown.has(s));
    });
  }, [map]);
  useEffect(run);
  useMapEvents({ zoomend: run });
  useEffect(() => {
    void document.fonts.ready.then(run);
    return () => cancelAnimationFrame(frame.current);
  }, [run]);
  return null;
}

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
  const [aim, setAim] = useState<number | null>(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const point = (id: number | null) => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAim(id), AIM);
  };
  const after = useMemo(() => {
    if (aim === null || !rnd || res.pinned.has(aim)) return null;
    const then = solve(layer, click(layer, picked, side, aim), side);
    return {
      steps: then.steps,
      chances: layer.mode === "RAAS" ? odds(layer, then, side) : null,
    };
  }, [aim, rnd, res, layer, picked, side]);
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
        const dim = !!after && !after.steps.has(idx);
        const odd = pk
          ? undefined
          : (idx !== aim && !dim && after?.chances ? after.chances : chances)?.get(idx);
        return (
          <Flag
            key={idx}
            at={pos(idx)}
            zone={shapes.get(idx)}
            radius={p.r}
            steps={[...st].sort((a, b) => a - b).join("/")}
            name={p.name}
            cls={!rnd ? "fixed" : pk ? "pk" : next ? "next" : ""}
            chance={odd === undefined ? undefined : percent(odd)}
            hint={
              odd === undefined
                ? undefined
                : next
                  ? tr("Шанс, что эта точка следующая")
                  : tr("Шанс, что эта точка выпадет")
            }
            dim={dim}
            onAim={(on) => rnd && point(on ? idx : null)}
            onClick={() => {
              if (!rnd) return;
              clearTimeout(timer.current);
              setAim(null);
              onToggle(idx);
            }}
          />
        );
      })}
      <Names />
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
