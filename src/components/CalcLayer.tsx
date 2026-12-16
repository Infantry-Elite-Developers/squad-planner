import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  Circle,
  CircleMarker,
  Marker,
  Polygon,
  Polyline,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import {
  DomEvent,
  divIcon,
  type DivIcon,
  type Marker as LeafletMarker,
  type PathOptions,
} from "leaflet";
import { aim, blast, reach, type Fall, type Solution } from "../ballistics";
import { avatar } from "../auth";
import {
  arcHint,
  arrival,
  bearing,
  gunWeapon,
  type Calc,
  type Falls,
  type Gun,
  type Mark,
  type Shot,
  reachers,
  whoHits,
} from "../calc";
import GunNums from "./GunNums";
import type { Crews } from "../crews";
import type { Peer } from "../live";
import { suppressNextClick } from "../dom";
import { endPreview, onPreview, preview } from "../drag";
import { ArcIcon } from "./Icons";
import { tr } from "../i18n";
import { fromLatLng, toLatLng, type Point } from "../map/coords";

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

function Line({ pts, o, closed }: { pts: Point[]; o: PathOptions; closed?: boolean }) {
  const Shape = closed ? Polygon : Polyline;
  const at = pts.map(ll);
  return (
    <>
      <Shape positions={at} pathOptions={under(o)} interactive={false} />
      <Shape positions={at} pathOptions={o} interactive={false} />
    </>
  );
}

function Ring({ center, radius, o }: { center: Point; radius: number; o: PathOptions }) {
  return (
    <>
      <Circle center={ll(center)} radius={radius} pathOptions={under(o)} interactive={false} />
      <Circle center={ll(center)} radius={radius} pathOptions={o} interactive={false} />
    </>
  );
}

const DOT: PathOptions = { color: HALO, weight: 1, fillColor: RED, fillOpacity: 1 };

function Dots({ pts }: { pts: Point[] }) {
  return pts.map((p, i) => (
    <CircleMarker key={i} center={ll(p)} radius={2.5} pathOptions={DOT} interactive={false} />
  ));
}

const hits = (f: Fall[]) => f.filter((p) => p.ok);

function Spread({ f, ink }: { f: Falls; ink: string }) {
  const outer = hits(f.outer);
  const inner = hits(f.inner);
  return (
    <>
      {outer.length > 2 && (
        <Line
          pts={outer}
          o={{ color: ink, weight: 1.5, fillColor: ink, fillOpacity: 0.15 }}
          closed
        />
      )}
      {inner.length > 2 && (
        <Line pts={inner} o={{ color: ink, weight: 1, fillColor: ink, fillOpacity: 0.3 }} closed />
      )}
      <Dots pts={f.cloud.filter((p) => !p.ok)} />
    </>
  );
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
const CROSS =
  '<svg class="cg-pic" viewBox="0 0 20 20" width="22" height="22" fill="none" stroke-width="1.8" stroke-linecap="round"><path d="M10 1.5v4M10 14.5v4M1.5 10h4M14.5 10h4M4.5 10a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0-11 0"/></svg>';

function gunIcon(src: string, n: number, c: string, crew: Peer[], mine: boolean) {
  const el = document.createElement("div");
  el.className = "cg";
  el.style.setProperty("--gc", c);
  el.innerHTML = src ? `<img class="cg-pic" src="/markers/default/${src}.svg" alt="">` : CROSS;
  const b = document.createElement("b");
  b.className = "cg-n";
  b.textContent = String(n);
  el.append(b);
  if (crew.length) {
    const tag = document.createElement("span");
    tag.className = "cg-crew";
    for (const p of crew.slice(0, 3)) {
      const img = document.createElement("img");
      img.src = avatar(p);
      img.alt = "";
      tag.append(img);
    }
    const who = document.createElement("span");
    who.textContent = crew.length > 1 ? `${crew[0].name} +${crew.length - 1}` : crew[0].name;
    tag.append(who);
    el.append(tag);
  }
  return divIcon({
    className: mine ? "calc-ui calc-gun mine" : "calc-ui calc-gun",
    html: el,
    iconSize: [34, 34],
  });
}
const RETICLE =
  '<svg viewBox="0 0 30 30" width="30" height="30" fill="none" stroke-linecap="round"><g class="h"><circle cx="15" cy="15" r="8.5"/><path d="M15 2v6M15 22v6M2 15h6M22 15h6"/></g><g class="f"><circle cx="15" cy="15" r="8.5"/><path d="M15 2v6M15 22v6M2 15h6M22 15h6"/></g><circle class="d" cx="15" cy="15" r="2"/></svg>';
const markIcon = (n: number, cls: string) =>
  cached(`m|${n}|${cls}`, () =>
    divIcon({
      className: `calc-ui calc-mark${cls}`,
      html: `${RETICLE}<i>${n}</i>`,
      iconSize: [30, 30],
    }),
  );
const NOBODY: Peer[] = [];

const meters = (n: number) => `${Math.round(n)} ${tr("м")}`;

const noMap = (el: HTMLElement | null) => {
  if (el) DomEvent.disableClickPropagation(el);
};

type LabelProps = { calc: Calc; m: Mark; s?: Solution; off: boolean; list: Shot[] };

function Label({ calc, m, s, off, list }: LabelProps) {
  const value = s ? aim(calc.weapon, s.angle) : "";
  const hi = calc.arc(m);
  const got = arrival(calc.weapon, calc.falls.get(m.id));
  const others = reachers(list.filter((x) => x.g.id !== calc.gun?.id));
  return (
    <Tooltip
      key={off ? "off" : "on"}
      permanent
      direction="auto"
      offset={[16, 0]}
      className={off ? "calc-label off" : "calc-label"}
    >
      {m.name && <span className="cl-name">{m.name}</span>}
      {!calc.gun && list.length > 0 && (
        <>
          <GunNums list={list} />
          {off && <span className="cl-sub">{whoHits([])}</span>}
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
            <b className="cl-aim">{value || tr("Не достать")}</b>
          </span>
          <span className="cl-sub">
            {value ? `${s.bearing.toFixed(1)}° · ${meters(s.dist)}` : whoHits(others)}
          </span>
          {value && got.cut && <span className="cl-pct">{got.short}</span>}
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

function GunMark({ g, at, mine, crew, toward, width, height, onMove, calc }: GunProps) {
  const ref = useRef<LeafletMarker>(null);
  const w = gunWeapon(g);
  const icon = useMemo(() => gunIcon(w.icon, g.n, g.c, crew, mine), [w.icon, g.n, g.c, crew, mine]);
  const turn = toward && bearing(at, toward);
  const tilt = w.icon.startsWith("deployables/") ? 45 : 0;
  useEffect(() => {
    const img = ref.current?.getElement()?.querySelector<HTMLElement>("img.cg-pic");
    if (img) img.style.transform = turn === undefined ? "" : `rotate(${turn - tilt}deg)`;
  }, [turn, tilt, icon]);
  return (
    <Marker
      ref={ref}
      position={ll(at)}
      icon={icon}
      draggable
      keyboard={false}
      zIndexOffset={mine ? 1000 : 950}
      eventHandlers={{
        click: () => calc.choose(g.id),
        drag: (e) => onMove(g.id, fit(fromLatLng(e.target.getLatLng()), width, height)),
        dragend: (e) => {
          suppressNextClick();
          calc.moveGun(g.id, fit(fromLatLng(e.target.getLatLng()), width, height));
          onMove(g.id, null);
        },
        contextmenu: () => calc.dropGun(g.id),
      }}
    >
      <Tooltip direction="top" offset={[0, -18]}>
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
  const target = focus ?? calc.marks.at(-1);
  const toward = target && at(target.id, target);
  const shaken = calc.guns.some((g) => stirred(g.id));
  const listOf = (m: Mark) =>
    shaken || stirred(m.id)
      ? calc.row({ ...m, ...at(m.id, m) }, (g) => at(g.id, g))
      : (calc.grid.get(m.id) ?? []);

  useMapEvents({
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
      {calc.guns
        .filter((g) => g.id !== mine?.id)
        .map((g) => (
          <Circle
            key={g.id}
            center={ll(at(g.id, g))}
            radius={reach(gunWeapon(g))}
            pathOptions={{ color: g.c, weight: 1.5, dashArray: "4 8", opacity: 0.55, fill: false }}
            interactive={false}
          />
        ))}
      {gun && (
        <>
          <Ring center={gun} radius={top} o={{ ...dashed, fillColor: ink, fillOpacity: 0.03 }} />
          {s0.min > 0 && <Ring center={gun} radius={s0.min} o={{ ...dashed, color: RED }} />}
        </>
      )}
      {gun &&
        calc.marks.map((m) => {
          const p = at(m.id, m);
          const s = shot(m);
          const ok = !!s && !isNaN(s.angle);
          const f = moving || stirred(m.id) ? undefined : calc.falls.get(m.id);
          return (
            <Fragment key={m.id}>
              {m.id === focus?.id && (
                <Line pts={[gun, p]} o={{ color: ok ? ink : RED, weight: 2, dashArray: "6 6" }} />
              )}
              {ok && (
                <>
                  {f ? (
                    <Spread f={f} ink={ink} />
                  ) : (
                    s0.moa > 0 && (
                      <>
                        <Line
                          pts={ellipse(p, s.bearing, s.across / 2, s.along / 2)}
                          o={{ color: ink, weight: 1.5, fillColor: ink, fillOpacity: 0.15 }}
                          closed
                        />
                        <Line
                          pts={ellipse(
                            p,
                            s.bearing,
                            (s.across / 2) * Math.SQRT1_2,
                            (s.along / 2) * Math.SQRT1_2,
                          )}
                          o={{ color: ink, weight: 1, fillColor: ink, fillOpacity: 0.3 }}
                          closed
                        />
                      </>
                    )
                  )}
                  {s0.dmg > 0 && (
                    <>
                      <Line
                        pts={
                          f
                            ? f.hurt
                            : ellipse(p, s.bearing, s.across / 2 + r100, s.along / 2 + r100)
                        }
                        o={{ ...dashed, weight: 1.5 }}
                        closed
                      />
                      <Line
                        pts={
                          f ? f.graze : ellipse(p, s.bearing, s.across / 2 + r25, s.along / 2 + r25)
                        }
                        o={{ ...dashed, weight: 1, dashArray: "3 6" }}
                        closed
                      />
                    </>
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
                .map(({ g, f }) => (
                  <Fragment key={`${m.id}|${g.id}`}>
                    <Spread f={f} ink={g.c} />
                    {f.hurt.length > 2 && (
                      <Line pts={f.hurt} o={{ ...dash(g.c), weight: 1.5 }} closed />
                    )}
                    {f.graze.length > 2 && (
                      <Line
                        pts={f.graze}
                        o={{ ...dash(g.c), weight: 1, dashArray: "3 6" }}
                        closed
                      />
                    )}
                  </Fragment>
                )),
        )}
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
            position={ll(at(m.id, m))}
            icon={markIcon(m.n, cls)}
            draggable
            keyboard={false}
            zIndexOffset={900}
            eventHandlers={{
              click: () => {
                onAim(m.id);
                onPick(m.id, false);
              },
              drag: (e) => {
                const p = fit(fromLatLng(e.target.getLatLng()), width, height);
                setDrag({ id: m.id, p });
                send(m.id, m, p);
              },
              dragend: (e) => {
                suppressNextClick();
                calc.move(m.id, fit(fromLatLng(e.target.getLatLng()), width, height));
                send(m.id, m, null);
                onAim(m.id);
                setDrag(null);
              },
              contextmenu: () => calc.remove(m.id),
            }}
          >
            {(m.name || s || (!calc.gun && calc.guns.length > 0)) && (
              <Label calc={calc} m={m} s={s} off={off} list={list} />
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
    </>
  );
}
