import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Circle,
  Marker,
  Pane,
  Polygon,
  Polyline,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import {
  DomUtil,
  divIcon,
  latLng,
  svg,
  type LatLngExpression,
  type Marker as Pin,
  type Path,
  type Renderer,
  type PathOptions,
} from "leaflet";
import type { CapturePoint, Layer } from "../data/types";
import type { Teams } from "../units";
import { toLatLng } from "../map/coords";
import { inkOf, laneInk, laneName, readable, ringOf, spread } from "../map/flags";
import { allPts } from "../map/lanes";
import { click, countFrom, lanesOf, odds, randomized, solve } from "../map/solver";
import { apart, around, center, outline, rim, within, type Zones } from "../map/shapes";
import { fmtLen } from "../drawings";
import { tr } from "../i18n";
import { useGlide, useLinger } from "../motion";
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
  onDrop: (i: number) => void;
  onUs: (us: 0 | 1) => void;
  zones?: Zones;
  edge: [number, number][];
};

const percent = (p: number) => (p < 0.01 ? "<1%" : `${Math.round(p * 100)}%`);

const flagIcon = (steps: number[], name: string, cls: string) =>
  divIcon({
    className: "flag-icon pt",
    html: `<div class="flag ${cls}" style="--ink:${inkOf(steps[0])};--ring:${ringOf(steps)}"><span class="num">${steps.join("/")}</span><span class="nm">${name}</span></div>`,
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
  card?: Row[];
  dim?: boolean;
  gone?: boolean;
  onAim: (on: boolean) => void;
  onClick: () => void;
  onDrop: () => void;
};

type Row = { step: number; lanes: number[]; chance?: string };

const AIM = 140;
const NEXT = 50;
const LEAVE = 110;
const FADE = 200;
const NO_ROWS = new Map<number, Row[]>();
const NO_STEPS = new Map<number, Set<number>>();
const HALO: PathOptions = { color: "#0c0e11", opacity: 0.45, fill: false };

function Card({ rows, pin, on }: { rows: Row[]; pin: Pin | null; on: boolean }) {
  const map = useMap();
  useEffect(() => {
    pin?.getTooltip()?.getElement()?.classList.toggle("out", !on);
  }, [pin, on]);
  const [x = 0, y = 0] = (pin?.getElement()?.style.translate ?? "").split(" ").map(parseFloat);
  const shift = [x || 0, y || 0];
  const top = pin ? map.latLngToContainerPoint(pin.getLatLng()).y + shift[1] : 0;
  const up = top > 60 + rows.length * 24;
  return (
    <Tooltip
      permanent
      className="lane-card"
      direction={up ? "top" : "bottom"}
      offset={[shift[0], shift[1] + (up ? -16 : 46)]}
      opacity={1}
    >
      {rows.map((r) => (
        <div key={r.step}>
          <span className="lanes">
            {r.lanes.map((l) => (
              <i key={l} style={{ background: laneInk(l) }}>
                {laneName(l)}
              </i>
            ))}
          </span>
          <span>{tr("{n}-я точка", { n: r.step })}</span>
          {r.chance && <b>{r.chance}</b>}
        </div>
      ))}
    </Tooltip>
  );
}

const SHORT_LEG = 60;

function Legs({ runs }: { runs: LatLngExpression[][] }) {
  const map = useMap();
  const [zoom, setZoom] = useState(() => map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  return runs.flatMap((run, r) =>
    run.slice(1).map((to, i) => {
      const [a, b] = [latLng(run[i]), latLng(to)];
      if (map.project(a, zoom).distanceTo(map.project(b, zoom)) < SHORT_LEG) return null;
      const len = Math.hypot(b.lat - a.lat, b.lng - a.lng);
      return (
        <Marker
          key={`${r}-${i}`}
          position={[(a.lat + b.lat) / 2, (a.lng + b.lng) / 2]}
          interactive={false}
          keyboard={false}
          zIndexOffset={-1000}
          icon={divIcon({
            className: "leg-len",
            html: `<span>${fmtLen(len)}</span>`,
            iconSize: [0, 0],
          })}
        />
      );
    }),
  );
}

function Flag({
  at,
  zone,
  radius,
  steps,
  name,
  cls,
  chance,
  card,
  dim,
  gone,
  onAim,
  onClick,
  onDrop,
}: FlagProps) {
  const [over, setOver] = useState(false);
  const pin = useRef<Pin>(null);
  const paths = useRef<(Path | null)[]>([]);
  const icon = useMemo(() => flagIcon(steps.split("/").map(Number), name, cls), [steps, name, cls]);
  useEffect(() => {
    const el = pin.current?.getElement();
    if (!el) return;
    el.classList.toggle("dim", !!(dim || gone));
    el.classList.toggle("gone", !!gone);
    const nm = el.querySelector(".nm")!;
    const label = nm.querySelector("b");
    if (!chance) return label?.remove();
    if (label) label.textContent = chance;
    else nm.append(Object.assign(document.createElement("b"), { textContent: chance }));
  }, [icon, chance, dim, gone]);
  const ink = cls === "fixed" ? "#ffffff" : inkOf(parseInt(steps));
  const [first] = useState<PathOptions>({ color: ink, opacity: 0, fillOpacity: 0 });
  const weight = over && !gone ? 5 : cls === "pk" ? 3 : 2;
  const opacity = gone ? 0 : dim ? 0.15 : over || cls ? 1 : 0.7;
  const fill = gone ? 0 : dim ? 0.02 : over ? 0.3 : cls === "pk" ? 0.25 : 0.1;
  const halo = gone ? 0 : dim ? 0.1 : 0.45;
  useGlide(
    [weight, opacity, fill, halo],
    FADE,
    ([w, o, f, h]) => {
      const [edge, line] = paths.current;
      edge?.setStyle({ ...HALO, weight: w + 2.5, opacity: h });
      line?.setStyle({ color: ink, fillColor: ink, weight: w, opacity: o, fillOpacity: f });
    },
    `${ink}${!!zone}`,
  );
  const rows = useMemo(() => (card ? new Map([[0, card]]) : NO_ROWS), [card]);
  const cards = useLinger(rows, 160);
  return (
    <>
      {[0, 1].map((i) => {
        const ref = (p: Path | null) => {
          paths.current[i] = p;
        };
        return zone ? (
          <Polygon
            key={i}
            ref={ref}
            positions={zone}
            smoothFactor={0}
            interactive={false}
            pathOptions={first}
          />
        ) : (
          <Circle
            key={i}
            ref={ref}
            center={at}
            radius={radius}
            interactive={false}
            pathOptions={first}
          />
        );
      })}
      <Marker
        ref={pin}
        position={at}
        icon={icon}
        riseOnHover
        eventHandlers={{
          click: onClick,
          contextmenu: onDrop,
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
      >
        {cards.map(({ key, item, on }) => (
          <Card key={key} rows={item} pin={pin.current} on={on} />
        ))}
      </Marker>
    </>
  );
}

type Course = { main: LatLngExpression[]; twigs: LatLngExpression[][] };

type LaneProps = { lane: number; course: Course; on: boolean; renderer: Renderer };

function Lane({ lane, course, on, renderer }: LaneProps) {
  const paths = useRef<(Path | null)[]>([]);
  useLayoutEffect(() => {
    for (const p of paths.current) p?.getElement()?.classList.toggle("out", !on);
  }, [on, course]);
  const color = laneInk(lane);
  return (
    <>
      <Polyline
        ref={(p) => {
          paths.current[0] = p;
          p?.getElement()?.setAttribute("pathLength", "1");
        }}
        positions={course.main}
        interactive={false}
        renderer={renderer}
        pathOptions={{ color, weight: 12, opacity: 1, className: "lane-run" }}
      />
      <Polyline
        ref={(p) => {
          paths.current[1] = p;
        }}
        positions={course.twigs}
        interactive={false}
        renderer={renderer}
        pathOptions={{ color, weight: 4, opacity: 1, className: "lane-twig" }}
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

const mainIcon = (cls: string, faction: string, ask: boolean) => {
  const el = document.createElement("div");
  el.className = `mainpt ${cls}${faction ? " fl" : ""}`;
  el.innerHTML = '<span class="sq"><span>M</span></span><span class="nm"></span>';
  el.querySelector(".nm")!.textContent = faction || "Main Base";
  if (ask) {
    const call = document.createElement("b");
    call.textContent = tr("Наш мейн?");
    el.querySelector(".nm")!.append(call);
  }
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

const partIcon = (cls: string) => {
  const html = document.createElement("div");
  html.className = `main-part ${cls}`;
  html.title = tr("Часть мейна");
  html.textContent = "M";
  return divIcon({ className: "flag-icon", html, iconSize: [22, 22] });
};

export default function CurPoints({
  points,
  layer,
  picked,
  us,
  onToggle,
  onDrop,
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
  const side = countFrom(layer, us ?? 0);
  const ask = us === null;
  const res = useMemo(() => solve(layer, picked, side), [layer, picked, side]);
  const chances = useMemo(() => (rnd ? odds(layer, res, side) : null), [rnd, layer, res, side]);
  const [aim, setAim] = useState<number | null>(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const point = (id: number | null) => {
    clearTimeout(timer.current);
    const wait = id === null ? LEAVE : aim === null ? AIM : NEXT;
    timer.current = window.setTimeout(() => setAim(id), wait);
  };
  const after = useMemo(() => {
    if (aim === null || !rnd || res.pinned.has(aim)) return null;
    const then = solve(layer, click(layer, picked, side, aim), side);
    return {
      steps: then.steps,
      chances: odds(layer, then, side),
      lanes: lanesOf(then, aim),
    };
  }, [aim, rnd, res, layer, picked, side]);
  const middles = useMemo(
    () =>
      layer.lanes.map((ln) =>
        ln.clusters.map((cl): [number, number] => {
          const at = cl.map((i) => latLng(centers.get(i) ?? toLatLng(points[i].x, points[i].y)));
          return [
            at.reduce((s, p) => s + p.lat, 0) / at.length,
            at.reduce((s, p) => s + p.lng, 0) / at.length,
          ];
        }),
      ),
    [layer, centers, points],
  );
  const courses = useMemo(() => {
    const out = new Map<number, Course>();
    if (aim === null || !rnd) return out;
    const alive = (after ?? res).steps;
    for (const l of after?.lanes ?? lanesOf(res, aim)) {
      const main = [toLatLng(...layer.mains[0]), ...middles[l], toLatLng(...layer.mains[1])];
      out.set(l, {
        main: side === 1 ? main.reverse() : main,
        twigs: layer.lanes[l].clusters.flatMap((cl, k) =>
          cl
            .filter((i) => alive.has(i))
            .map((i) => [centers.get(i) ?? toLatLng(points[i].x, points[i].y), middles[l][k]]),
        ),
      });
    }
    return out;
  }, [aim, rnd, after, res, layer, middles, side, centers, points]);
  const runs = useLinger(courses, FADE);
  const flags = useLinger(ask ? NO_STEPS : res.steps, FADE);
  const [lines] = useState(() => svg({ pane: "lanePane", padding: 0.5 }));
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
      <Legs runs={lns} />
      <Pane name="lanePane" style={{ zIndex: 405, opacity: 0.5, pointerEvents: "none" }}>
        {runs.map(({ key, item, on }) => (
          <Lane key={key} lane={key} course={item} on={on} renderer={lines} />
        ))}
      </Pane>
      {flags.map(({ key: idx, item: st, on }) => {
        const p = points[idx];
        const pk = rnd && res.pinned.has(idx);
        const next = rnd && on && !pk && st.has(res.next);
        const dim = !!after && !after.steps.has(idx);
        const odd = pk
          ? undefined
          : (idx !== aim && !dim && after?.chances ? after.chances : chances)?.get(idx);
        const own = idx === aim && rnd ? res.lanes.get(idx) : undefined;
        const card =
          own &&
          [...own]
            .sort(([a], [b]) => a - b)
            .map(([step, lanes]) => {
              const p = pk ? undefined : chances?.get(idx)?.steps.get(step);
              return { step, lanes, chance: p === undefined ? undefined : percent(p) };
            });
        return (
          <Flag
            key={idx}
            at={pos(idx)}
            zone={shapes.get(idx)}
            radius={p.r}
            steps={[...st].sort((a, b) => a - b).join("/")}
            name={p.name}
            cls={!rnd ? "fixed" : pk ? "pk" : next ? "next" : ""}
            chance={odd && percent(odd.all)}
            card={card}
            dim={dim}
            gone={!on}
            onAim={(over) => rnd && on && point(over ? idx : null)}
            onClick={() => {
              if (!rnd || !on) return;
              clearTimeout(timer.current);
              setAim(null);
              onToggle(idx);
            }}
            onDrop={() => {
              if (!pk) return;
              clearTimeout(timer.current);
              setAim(null);
              onDrop(idx);
            }}
          />
        );
      })}
      <Names />
      <Marker
        position={toLatLng(...m1)}
        icon={mainIcon(mCls(0), (us === 1 ? teams?.red.faction : teams?.blue.faction) ?? "", ask)}
        eventHandlers={{ click: () => onUs(0) }}
      />
      <Marker
        position={toLatLng(...m2)}
        icon={mainIcon(mCls(1), (us === 1 ? teams?.blue.faction : teams?.red.faction) ?? "", ask)}
        eventHandlers={{ click: () => onUs(1) }}
      />
    </>
  );
}
