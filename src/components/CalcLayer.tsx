import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Circle,
  CircleMarker,
  Marker,
  Pane,
  Polygon,
  Polyline,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import {
  DomEvent,
  DomUtil,
  canvas,
  divIcon,
  latLngBounds,
  svg,
  type DivIcon,
  type LatLng,
  type LatLngExpression,
  type LeafletEvent,
  type Map as LeafletMap,
  type Marker as LeafletMarker,
  type PathOptions,
  type Renderer,
  type Tooltip as LeafletTooltip,
} from "leaflet";
import { aim, blast, reach, type Fall, type Solution } from "../ballistics";
import { gunIcon } from "./gunIcon";
import {
  arcHint,
  bearing,
  current,
  gunWeapon,
  otherArc,
  type Calc,
  type Falls,
  type Gun,
  type Mark,
  type Shot,
  reachers,
  whoReaches,
} from "../calc";
import GunNums from "./GunNums";
import type { Crews } from "../crews";
import type { Peer } from "../live";
import { ctrlTap, suppressNextClick } from "../dom";
import { endPreview, onPreview, preview } from "../drag";
import { ArcIcon } from "./Icons";
import { tr } from "../i18n";
import { fromLatLng, toLatLng, type Point } from "../map/coords";
import { useProbe, useSpan } from "../probe";
import { between, visible } from "../rings";
import { useScale } from "../scale";
import { TAG_GAP, arrange, type Side } from "../tags";
import { TOUCH } from "../touch";

const RED = "#ff6b66";
const HALO = "#0c0e11";
const dash = (ink: string): PathOptions => ({
  color: ink,
  weight: 2,
  dashArray: "8 6",
  fillOpacity: 0,
});
const ll = (p: Point) => toLatLng(p.x, p.y);
const fit = (p: Point, w: number, h: number): Point => ({
  x: Math.min(Math.max(p.x, 0), w),
  y: Math.min(Math.max(p.y, 0), h),
});

const under = (o: PathOptions): PathOptions => ({
  ...o,
  color: HALO,
  weight: (o.weight ?? 2) + 2.5,
  opacity: 0.55,
  fill: false,
});

const samePts = (a: Point[], b: Point[]) =>
  a === b || (a.length === b.length && a.every((p, i) => p.x === b[i].x && p.y === b[i].y));
const sameOpts = (a: PathOptions, b: PathOptions) => {
  const keys = Object.keys(a) as (keyof PathOptions)[];
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
};

type LineProps = { pts: Point[]; o: PathOptions; r: Renderer; closed?: boolean };

const Line = memo(
  function Line({ pts, o, r, closed }: LineProps) {
    const Shape = closed ? Polygon : Polyline;
    const at = pts.map(ll);
    return (
      <>
        <Shape positions={at} pathOptions={under(o)} renderer={r} interactive={false} />
        <Shape positions={at} pathOptions={o} renderer={r} interactive={false} />
      </>
    );
  },
  (a, b) => a.closed === b.closed && a.r === b.r && samePts(a.pts, b.pts) && sameOpts(a.o, b.o),
);

type RingProps = { center: Point; radius: number; o: PathOptions; r: Renderer; halo?: boolean };

const Ring = memo(
  function Ring({ center, radius, o, r, halo = true }: RingProps) {
    const at = ll(center);
    return (
      <>
        {halo && (
          <Circle
            center={at}
            radius={radius}
            pathOptions={under(o)}
            renderer={r}
            interactive={false}
          />
        )}
        <Circle center={at} radius={radius} pathOptions={o} renderer={r} interactive={false} />
      </>
    );
  },
  (a, b) =>
    a.r === b.r &&
    a.halo === b.halo &&
    a.radius === b.radius &&
    a.center.x === b.center.x &&
    a.center.y === b.center.y &&
    sameOpts(a.o, b.o),
);

const DOT: PathOptions = { color: HALO, weight: 1, fillColor: RED, fillOpacity: 1 };

const Dots = memo(
  function Dots({ pts, r }: { pts: Point[]; r: Renderer }) {
    return pts.map((p, i) => (
      <CircleMarker
        key={i}
        center={ll(p)}
        radius={2.5}
        pathOptions={DOT}
        renderer={r}
        interactive={false}
      />
    ));
  },
  (a, b) => a.r === b.r && samePts(a.pts, b.pts),
);

const hits = (f: Fall[]) => f.filter((p) => p.ok);

type SpreadProps = { f: Falls; ink: string; r: Renderer; dots: boolean; half: boolean };

const Spread = memo(function Spread({ f, ink, r, dots, half }: SpreadProps) {
  const outer = hits(f.outer);
  const inner = hits(f.inner);
  return (
    <>
      {outer.length > 2 && (
        <Line
          pts={outer}
          o={{ color: ink, weight: 1.5, fillColor: ink, fillOpacity: 0.15 }}
          r={r}
          closed
        />
      )}
      {half && inner.length > 2 && (
        <Line
          pts={inner}
          o={{ color: ink, weight: 1, fillColor: ink, fillOpacity: 0.3 }}
          r={r}
          closed
        />
      )}
      {dots && <Dots pts={f.cloud.filter((p) => !p.ok)} r={r} />}
    </>
  );
});

const PANE = { pointerEvents: "none" } as const;

const PROBE = divIcon({ className: "calc-probe", iconSize: [14, 14] });

const TRACK: PathOptions = {
  color: "#fff",
  weight: 1.5,
  opacity: 0.9,
  dashArray: "6 5",
};

function ProbeRing() {
  const p = useProbe();
  const line = useMemo(() => svg({ pane: "calc-aim", padding: 0.5 }), []);
  useEffect(
    () => () => {
      line.remove();
    },
    [line],
  );
  if (!p) return null;
  return (
    <>
      <Polyline
        positions={[ll(p.from), ll(p.to)]}
        pathOptions={TRACK}
        className="calc-track"
        renderer={line}
        interactive={false}
      />
      <Marker position={ll(p.at)} icon={PROBE} interactive={false} keyboard={false} />
    </>
  );
}

function KeepInView() {
  const span = useSpan();
  const map = useMap();
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!span) {
      last.current = null;
      return;
    }
    if (span.key === last.current) return;
    last.current = span.key;
    const pad = 48;
    const size = map.getSize();
    const hide = Math.max(0, map.getContainer().getBoundingClientRect().bottom - span.top);
    const seen = [span.a, span.b].every((q) => {
      const c = map.latLngToContainerPoint(ll(q));
      return c.x >= pad && c.x <= size.x - pad && c.y >= pad && c.y <= size.y - hide - pad;
    });
    if (seen) return;
    map.fitBounds(latLngBounds([ll(span.a), ll(span.b)]), {
      paddingTopLeft: [pad, pad],
      paddingBottomRight: [pad, hide + pad],
      maxZoom: map.getZoom(),
    });
  }, [span, map]);
  return null;
}

function useSpot() {
  const seen = useRef(new Map<string, { x: number; y: number; at: LatLngExpression }>());
  return (id: string, p: Point) => {
    const was = seen.current.get(id);
    if (was && was.x === p.x && was.y === p.y) return was.at;
    const at = ll(p);
    seen.current.set(id, { x: p.x, y: p.y, at });
    return at;
  };
}

function ellipse(c: Point, bearing: number, across: number, along: number) {
  const b = (bearing * Math.PI) / 180;
  const u = { x: Math.sin(b), y: -Math.cos(b) };
  const v = { x: Math.cos(b), y: Math.sin(b) };
  return Array.from({ length: 40 }, (_, i) => {
    const t = (i / 40) * 2 * Math.PI;
    const a = across * Math.cos(t);
    const l = along * Math.sin(t);
    return { x: c.x + v.x * a + u.x * l, y: c.y + v.y * a + u.y * l };
  });
}

const icons = new Map<string, DivIcon>();
const cached = (key: string, make: () => DivIcon) => {
  if (!icons.has(key)) icons.set(key, make());
  return icons.get(key)!;
};
const PIN =
  '<svg viewBox="0 0 28 34" width="28" height="34"><path d="M14 33.5C14 33.5 3.5 22.5 3.5 12.5a10.5 10.5 0 1 1 21 0c0 10-10.5 21-10.5 21z"/></svg>';
const markIcon = (n: number, cls: string) =>
  cached(`m|${n}|${cls}`, () =>
    divIcon({
      className: `calc-ui calc-mark${cls}`,
      html: `${PIN}<i>${n}</i>`,
      iconSize: [28, 34],
      iconAnchor: [14, 34],
      tooltipAnchor: [0, -22],
    }),
  );
const NOBODY: Peer[] = [];

const meters = (n: number) => `${Math.round(n)} ${tr("м")}`;

const noMap = (el: HTMLElement | null) => {
  if (el) DomEvent.disableClickPropagation(el);
};

type Tags = Map<string, { tip: LeafletTooltip; n: number; full: boolean }>;

const PUSH = TAG_GAP - 6;

function turn(tip: LeafletTooltip, side: Side) {
  if (tip.options.direction === side) return;
  tip.options.direction = side;
  tip.options.offset = [side === "right" ? PUSH : -PUSH, 0];
  tip.update();
}

function settle(map: LeafletMap, tags: Tags) {
  const list = [...tags.values()]
    .filter((t) => t.tip.getElement()?.isConnected && t.tip.getLatLng())
    .sort((a, b) => a.n - b.n);
  const tagOf = ({ tip }: { tip: LeafletTooltip }) => {
    const p = map.latLngToLayerPoint(tip.getLatLng()!);
    const el = tip.getElement()!;
    return { x: p.x, y: p.y - 22, w: el.offsetWidth, h: el.offsetHeight };
  };
  const pins = [
    ...map.getPane("markerPane")!.querySelectorAll<HTMLElement>(".calc-mark, .calc-gun"),
  ].map((el) => {
    const p = DomUtil.getPosition(el);
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    return { x: p.x - w / 2, y: p.y - h, w, h };
  });
  const o = map.containerPointToLayerPoint([0, 0]);
  const size = map.getSize();
  const main = list.find((t) => t.full);
  const small = list.filter((t) => !t.full);
  const got = arrange(main ? tagOf(main) : null, small.map(tagOf), pins, {
    x: o.x,
    y: o.y,
    w: size.x,
    h: size.y,
  });
  if (main) turn(main.tip, got.main);
  small.forEach(({ tip }, i) => {
    const side = got.rest[i];
    tip.getElement()!.classList.toggle("hid", !side);
    if (side) turn(tip, side);
  });
}

function Shown({ run }: { run: () => void }) {
  useLayoutEffect(run);
  return null;
}

type LabelProps = {
  calc: Calc;
  m: Mark;
  s?: Solution;
  from?: Point;
  to: Point;
  off: boolean;
  list: Shot[];
  full: boolean;
  tags: Tags;
  run: () => void;
};

function Label({ calc, m, s, from, to, off, list, full, tags, run }: LabelProps) {
  const value = s ? aim(calc.weapon, s.angle) : "";
  const hi = calc.arc(m);
  const swap = s && !value && from ? otherArc(calc.weapon, from, to, hi, calc.z) : null;
  const { id, n } = m;
  const keep = useCallback(
    (tip: LeafletTooltip | null) => {
      if (!tip) return;
      tags.set(id, { tip, n, full });
      return () => {
        if (tags.get(id)?.tip === tip) tags.delete(id);
      };
    },
    [tags, id, n, full],
  );
  const others = reachers(list.filter((x) => x.g.id !== calc.gun?.id));
  if (!full)
    return value ? (
      <Tooltip
        key="small"
        ref={keep}
        permanent
        direction="right"
        offset={[PUSH, 0]}
        className="calc-label small"
      >
        <b className="cl-aim">{value}</b>
        <Shown run={run} />
      </Tooltip>
    ) : null;
  return (
    <Tooltip
      key={off ? "off" : "on"}
      ref={keep}
      permanent
      direction="right"
      offset={[PUSH, 0]}
      className={off ? "calc-label full off" : "calc-label full"}
    >
      <Shown run={run} />
      {m.name && <span className="cl-name">{m.name}</span>}
      {!calc.gun && list.length > 0 && (
        <>
          <GunNums list={list} />
          {off && <span className="cl-sub">{whoReaches([])}</span>}
        </>
      )}
      {s && (
        <>
          <span className="cl-row">
            {calc.weapon.both && (
              <button
                ref={noMap}
                className={hi ? "calc-flip" : "calc-flip low"}
                title={arcHint(hi)}
                aria-label={hi ? tr("Навесная") : tr("Настильная")}
                onClick={() => calc.flip(m.id)}
              >
                <ArcIcon high={hi} />
              </button>
            )}
            <b className="cl-aim">{value || swap?.no || tr("Не достать")}</b>
          </span>
          <span className="cl-sub">
            {value
              ? `${s.bearing.toFixed(1)}° · ${meters(s.dist)}`
              : (swap?.yes ?? whoReaches(others))}
          </span>
        </>
      )}
    </Tooltip>
  );
}

type Props = {
  calc: Calc;
  width: number;
  height: number;
  hot: string | null;
  aimed: string | null;
  crews: Crews;
  onAim: (id: string) => void;
  onPick: (id: string, fresh: boolean) => void;
};

type GunProps = {
  g: Gun;
  at: Point;
  mine: boolean;
  crew: Peer[];
  toward: Point | undefined;
  width: number;
  height: number;
  onMove: (id: string, p: Point | null) => void;
  calc: Calc;
};

const grabbed = new WeakMap<object, { d: Point; at?: Point }>();
const grab = (map: LeafletMap, e: LeafletEvent) => {
  const m = e.target as LeafletMarker;
  const px = fromLatLng(map.layerPointToLatLng(DomUtil.getPosition(m.getElement()!)));
  const at = fromLatLng(m.getLatLng());
  grabbed.set(m, { d: { x: at.x - px.x, y: at.y - px.y } });
};
const held = (e: LeafletEvent): Point => {
  const g = grabbed.get(e.target);
  const ll = (e as LeafletEvent & { latlng?: LatLng }).latlng;
  if (g && ll) {
    const p = fromLatLng(ll);
    g.at = { x: p.x + g.d.x, y: p.y + g.d.y };
  }
  return g?.at ?? fromLatLng(ll ?? (e.target as LeafletMarker).getLatLng());
};

function GunMark({ g, at, mine, crew, toward, width, height, onMove, calc }: GunProps) {
  const ref = useRef<LeafletMarker>(null);
  const map = useMap();
  const w = gunWeapon(g);
  const icon = useMemo(() => gunIcon(w.icon, g.n, g.c, crew, mine), [w.icon, g.n, g.c, crew, mine]);
  const { x, y } = at;
  const spot = useMemo(() => toLatLng(x, y), [x, y]);
  const turn = toward && bearing(at, toward);
  const tilt = w.icon.startsWith("deployables/") ? 45 : 0;
  useEffect(() => {
    const img = ref.current?.getElement()?.querySelector<HTMLElement>("img.cg-pic");
    if (img) img.style.transform = turn === undefined ? "" : `rotate(${turn - tilt}deg)`;
  }, [turn, tilt, icon]);
  return (
    <Marker
      ref={ref}
      position={spot}
      icon={icon}
      draggable
      keyboard={false}
      zIndexOffset={mine ? 1000 : 950}
      eventHandlers={{
        click: () => calc.choose(g.id),
        dragstart: (e) => grab(map, e),
        drag: (e) => onMove(g.id, fit(held(e), width, height)),
        dragend: (e) => {
          suppressNextClick();
          calc.moveGun(g.id, fit(held(e), width, height));
          onMove(g.id, null);
        },
        contextmenu: (e) => {
          if (!ctrlTap(e.originalEvent)) calc.dropGun(g.id);
        },
      }}
    >
      <Tooltip direction="top" offset={[0, -4]}>
        {tr("Орудие {n}: {w}", { n: g.n, w: tr(w.name) })}
        {crew.length > 0 && ` · ${crew.map((p) => p.name).join(", ")}`}
      </Tooltip>
    </Marker>
  );
}

export default function CalcLayer({
  calc,
  width,
  height,
  hot,
  aimed,
  crews,
  onAim,
  onPick,
}: Props) {
  const map = useMap();
  const scale = useScale(map);
  const rings = useMemo(() => canvas({ pane: "calc-rings", padding: 0.5 }), []);
  const aim = useMemo(() => canvas({ pane: "calc-aim", padding: 0.5 }), []);
  useEffect(
    () => () => {
      rings.remove();
      aim.remove();
    },
    [rings, aim],
  );
  const spot = useSpot();
  const [gunAt, setGunAt] = useState<{ id: string; p: Point } | null>(null);
  const [drag, setDrag] = useState<{ id: string; p: Point } | null>(null);
  const [peers, setPeers] = useState<Record<number, Record<string, Point>>>({});
  useEffect(() => {
    const base = new Map<string, Point>([...calc.guns, ...calc.marks].map((x) => [x.id, x]));
    return onPreview(map, ({ ids, dx, dy, by }) => {
      if (!by) return;
      const ours = ids.filter((id) => base.has(id));
      setPeers((p) => {
        if (!ours.length || (!dx && !dy)) {
          if (!(by in p)) return p;
          const n = { ...p };
          delete n[by];
          return n;
        }
        const to = Object.fromEntries(
          ours.map((id) => {
            const o = base.get(id)!;
            return [id, { x: o.x + dx, y: o.y + dy }];
          }),
        );
        return { ...p, [by]: to };
      });
    });
  }, [map, calc.guns, calc.marks]);
  const far = (id: string) => {
    for (const k in peers) if (peers[k][id]) return peers[k][id];
    return undefined;
  };
  const at = (id: string, p: Point): Point =>
    gunAt?.id === id ? gunAt.p : drag?.id === id ? drag.p : (far(id) ?? p);
  const stirred = (id: string) => gunAt?.id === id || drag?.id === id || !!far(id);
  const mine = calc.gun;
  const gun = mine && at(mine.id, mine);
  const moving = !!mine && stirred(mine.id);
  const shot = (m: Mark) => {
    if (!gun) return undefined;
    if (!moving && !stirred(m.id)) return calc.shots.get(m.id);
    return calc.fire(gun, at(m.id, m), calc.arc(m));
  };
  const pick = drag?.id ?? hot ?? aimed;
  const focus = calc.marks.find((m) => m.id === pick);
  const target = current(calc.marks, pick);
  const [over, setOver] = useState<string | null>(null);
  const full = current(calc.marks, drag?.id ?? over ?? pick)?.id;
  const [tags] = useState<Tags>(() => new Map());
  const frame = useRef(0);
  const run = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => settle(map, tags));
  }, [map, tags]);
  useLayoutEffect(run);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const toward = target && at(target.id, target);
  const shaken = calc.guns.some((g) => stirred(g.id));
  const listOf = (m: Mark) =>
    shaken || stirred(m.id)
      ? calc.row({ ...m, ...at(m.id, m) }, (g) => at(g.id, g))
      : (calc.grid.get(m.id) ?? []);

  useMapEvents({
    zoomend: run,
    moveend: run,
    resize: run,
    click(e) {
      const p = fromLatLng(e.latlng);
      if (p.x < 0 || p.y < 0 || p.x > width || p.y > height) return;
      if (!calc.guns.length || calc.arm) {
        calc.place(p);
        return;
      }
      const id = calc.add(p);
      onAim(id);
      onPick(id, true);
    },
  });

  const s0 = calc.weapon.shell;
  const top = reach(calc.weapon);
  const r100 = s0.dmg ? blast(s0, 100) : 0;
  const r25 = s0.dmg ? blast(s0, 25) : 0;
  const ink = calc.ink;
  const dashed = dash(ink);
  const send = (id: string, from: Point, p: Point | null) =>
    p ? preview(map, { ids: [id], src: id, dx: p.x - from.x, dy: p.y - from.y }) : endPreview(map);
  const moveGun = (id: string, p: Point | null) => {
    setGunAt(p ? { id, p } : null);
    const g = calc.guns.find((x) => x.id === id);
    if (g) send(id, g, p);
  };

  return (
    <>
      <Pane name="calc-rings" style={{ ...PANE, zIndex: 410 }}>
        {calc.guns
          .filter((g) => g.id !== mine?.id)
          .map((g) => (
            <Ring
              key={g.id}
              center={at(g.id, g)}
              radius={reach(gunWeapon(g))}
              o={{ color: g.c, weight: 1.5, dashArray: "4 8", opacity: 0.55, fill: false }}
              r={rings}
              halo={false}
            />
          ))}
        {gun && (
          <>
            <Ring
              center={gun}
              radius={top}
              o={{ ...dashed, fillColor: ink, fillOpacity: 0.03 }}
              r={rings}
            />
            {s0.min > 0 && (
              <Ring center={gun} radius={s0.min} o={{ ...dashed, color: RED }} r={rings} />
            )}
          </>
        )}
      </Pane>
      <Pane name="calc-aim" style={{ ...PANE, zIndex: 420 }}>
        {gun &&
          calc.marks.map((m) => {
            const p = at(m.id, m);
            const s = shot(m);
            const ok = !!s && !isNaN(s.angle);
            const f = moving || stirred(m.id) ? undefined : calc.falls.get(m.id);
            const thin = s ? (Math.min(s.across, s.along) / 2) * (1 - Math.SQRT1_2) : 0;
            const see = visible(
              { inner: f ? between(f.outer, f.inner) : thin, hurt: r100, graze: r25 },
              scale,
            );
            return (
              <Fragment key={m.id}>
                {m.id === focus?.id && (
                  <Line
                    pts={[gun, p]}
                    o={{ color: ok ? ink : RED, weight: 2, dashArray: "6 6" }}
                    r={aim}
                  />
                )}
                {ok && (
                  <>
                    {f ? (
                      <Spread f={f} ink={ink} r={aim} dots={m.id === target?.id} half={see.inner} />
                    ) : (
                      s0.moa > 0 && (
                        <>
                          <Line
                            pts={ellipse(p, s.bearing, s.across / 2, s.along / 2)}
                            o={{ color: ink, weight: 1.5, fillColor: ink, fillOpacity: 0.15 }}
                            r={aim}
                            closed
                          />
                          {see.inner && (
                            <Line
                              pts={ellipse(
                                p,
                                s.bearing,
                                (s.across / 2) * Math.SQRT1_2,
                                (s.along / 2) * Math.SQRT1_2,
                              )}
                              o={{ color: ink, weight: 1, fillColor: ink, fillOpacity: 0.3 }}
                              r={aim}
                              closed
                            />
                          )}
                        </>
                      )
                    )}
                    {see.hurt && (
                      <Line
                        pts={
                          f
                            ? f.hurt
                            : ellipse(p, s.bearing, s.across / 2 + r100, s.along / 2 + r100)
                        }
                        o={{ ...dashed, weight: 1.5 }}
                        r={aim}
                        closed
                      />
                    )}
                    {see.graze && (
                      <Line
                        pts={
                          f ? f.graze : ellipse(p, s.bearing, s.across / 2 + r25, s.along / 2 + r25)
                        }
                        o={{ ...dashed, weight: 1, dashArray: "3 6" }}
                        r={aim}
                        closed
                      />
                    )}
                  </>
                )}
              </Fragment>
            );
          })}
        {!mine &&
          calc.marks.map((m) =>
            stirred(m.id)
              ? null
              : (calc.lands.get(m.id) ?? [])
                  .filter(({ g }) => !stirred(g.id))
                  .map(({ g, f }) => {
                    const w = gunWeapon(g).shell;
                    const see = visible(
                      {
                        inner: between(f.outer, f.inner),
                        hurt: w.dmg ? blast(w, 100) : 0,
                        graze: w.dmg ? blast(w, 25) : 0,
                      },
                      scale,
                    );
                    return (
                      <Fragment key={`${m.id}|${g.id}`}>
                        <Spread
                          f={f}
                          ink={g.c}
                          r={aim}
                          dots={m.id === target?.id}
                          half={see.inner}
                        />
                        {see.hurt && f.hurt.length > 2 && (
                          <Line pts={f.hurt} o={{ ...dash(g.c), weight: 1.5 }} r={aim} closed />
                        )}
                        {see.graze && f.graze.length > 2 && (
                          <Line
                            pts={f.graze}
                            o={{ ...dash(g.c), weight: 1, dashArray: "3 6" }}
                            r={aim}
                            closed
                          />
                        )}
                      </Fragment>
                    );
                  }),
          )}
      </Pane>
      {calc.marks.map((m) => {
        const s = shot(m);
        const was = calc.shots.get(m.id);
        const list = calc.gun ? (calc.grid.get(m.id) ?? []) : listOf(m);
        const off = calc.gun
          ? !!was && isNaN(was.angle)
          : calc.guns.length > 0 && !reachers(list).length;
        const cls = `${pick === m.id ? " hot" : ""}${off ? " off" : ""}`;
        return (
          <Marker
            key={m.id}
            position={spot(m.id, at(m.id, m))}
            icon={markIcon(m.n, cls)}
            draggable
            keyboard={false}
            zIndexOffset={900}
            eventHandlers={{
              mouseover: () => {
                if (!TOUCH) setOver(m.id);
              },
              mouseout: () => setOver(null),
              click: () => {
                onAim(m.id);
                onPick(m.id, false);
              },
              dragstart: (e) => grab(map, e),
              drag: (e) => {
                const p = fit(held(e), width, height);
                setDrag({ id: m.id, p });
                send(m.id, m, p);
              },
              dragend: (e) => {
                suppressNextClick();
                calc.move(m.id, fit(held(e), width, height));
                send(m.id, m, null);
                onAim(m.id);
                setDrag(null);
              },
              contextmenu: (e) => {
                if (!ctrlTap(e.originalEvent)) calc.remove(m.id);
              },
            }}
          >
            {(m.name || s || (!calc.gun && calc.guns.length > 0)) && (
              <Label
                calc={calc}
                m={m}
                s={s}
                from={gun ?? undefined}
                to={at(m.id, m)}
                off={off}
                list={list}
                full={m.id === full}
                tags={tags}
                run={run}
              />
            )}
          </Marker>
        );
      })}
      {calc.guns.map((g) => (
        <GunMark
          key={g.id}
          g={g}
          at={at(g.id, g)}
          mine={g.id === mine?.id}
          crew={crews[g.id] ?? NOBODY}
          toward={toward}
          width={width}
          height={height}
          onMove={moveGun}
          calc={calc}
        />
      ))}
      <ProbeRing />
      <KeepInView />
    </>
  );
}
