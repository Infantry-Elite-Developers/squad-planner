import { Fragment, useEffect, useRef, useState } from "react";
import {
  Circle,
  CircleMarker,
  Marker,
  Polygon,
  Polyline,
  Tooltip,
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
import { arcHint, arrival, type Calc, type Falls, type Mark } from "../calc";
import { suppressNextClick } from "../dom";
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
const gunIcon = (src: string) =>
  cached(`g|${src}`, () =>
    divIcon({
      className: "calc-ui calc-gun",
      html: src
        ? `<img src="/markers/default/${src}.svg" alt="">`
        : `<svg viewBox="0 0 20 20" width="22" height="22" fill="none" style="stroke:var(--sp-calc)" stroke-width="1.8" stroke-linecap="round"><path d="M10 1.5v4M10 14.5v4M1.5 10h4M14.5 10h4M4.5 10a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0-11 0"/></svg>`,
      iconSize: [34, 34],
    }),
  );
const markIcon = (n: number, cls: string) =>
  cached(`m|${n}|${cls}`, () =>
    divIcon({
      className: `calc-ui calc-mark${cls}`,
      html: `<i>${n}</i>`,
      iconSize: [24, 24],
    }),
  );

const meters = (n: number) => `${Math.round(n)} ${tr("м")}`;

const noMap = (el: HTMLElement | null) => {
  if (el) DomEvent.disableClickPropagation(el);
};

function Label({ calc, m, s }: { calc: Calc; m: Mark; s?: Solution }) {
  const value = s ? aim(calc.weapon, s.angle) : "";
  const hi = calc.arc(m);
  const off = !!s && !value;
  const got = arrival(calc.weapon, calc.falls.get(m.id));
  return (
    <Tooltip
      key={off ? "off" : "on"}
      permanent
      direction="auto"
      offset={[14, 0]}
      className={off ? "calc-label off" : "calc-label"}
    >
      {m.name && <span className="cl-name">{m.name}</span>}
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
            {s.bearing.toFixed(1)}° · {meters(s.dist)}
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
  onAim: (id: string) => void;
  onPick: (id: string, fresh: boolean) => void;
};

export default function CalcLayer({ calc, width, height, hot, aimed, onAim, onPick }: Props) {
  const [gunAt, setGunAt] = useState<Point | null>(null);
  const [drag, setDrag] = useState<{ id: string; p: Point } | null>(null);
  const gun = gunAt ?? calc.gun;
  const live = !!gunAt || !!drag;
  const shot = (m: Mark) => {
    if (!gun) return undefined;
    if (!live) return calc.shots.get(m.id);
    return calc.fire(gun, drag?.id === m.id ? drag.p : m, calc.arc(m));
  };
  const gunRef = useRef<LeafletMarker>(null);
  const target = calc.marks.find((m) => m.id === (drag?.id ?? hot ?? aimed)) ?? calc.marks.at(-1);
  const turn = target && shot(target)?.bearing;
  const tilt = calc.weapon.icon.startsWith("deployables/") ? 45 : 0;
  useEffect(() => {
    const img = gunRef.current?.getElement()?.querySelector("img");
    if (img) img.style.transform = turn === undefined ? "" : `rotate(${turn - tilt}deg)`;
  }, [turn, tilt, calc.weapon.icon, gun]);

  useMapEvents({
    click(e) {
      const p = fromLatLng(e.latlng);
      if (p.x < 0 || p.y < 0 || p.x > width || p.y > height) return;
      if (!calc.gun) return calc.place(p);
      const id = calc.add(p);
      onAim(id);
      onPick(id, true);
    },
  });

  const s0 = calc.weapon.shell;
  const far = reach(calc.weapon);
  const r100 = s0.dmg ? blast(s0, 100) : 0;
  const r25 = s0.dmg ? blast(s0, 25) : 0;
  const ink = calc.ink;
  const dashed = dash(ink);

  return (
    <>
      {gun && (
        <>
          <Ring center={gun} radius={far} o={{ ...dashed, fillColor: ink, fillOpacity: 0.03 }} />
          {s0.min > 0 && <Ring center={gun} radius={s0.min} o={{ ...dashed, color: RED }} />}
        </>
      )}
      {calc.marks.map((m) => {
        const p = drag?.id === m.id ? drag.p : m;
        const s = shot(m);
        const ok = !!s && !isNaN(s.angle);
        const f = gunAt || drag?.id === m.id ? undefined : calc.falls.get(m.id);
        return (
          <Fragment key={m.id}>
            {gun && (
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
                        f ? f.hurt : ellipse(p, s.bearing, s.across / 2 + r100, s.along / 2 + r100)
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
      {calc.marks.map((m) => {
        const s = shot(m);
        const was = calc.shots.get(m.id);
        const cls = `${hot === m.id ? " hot" : ""}${was && isNaN(was.angle) ? " off" : ""}`;
        return (
          <Marker
            key={m.id}
            position={ll(drag?.id === m.id ? drag.p : m)}
            icon={markIcon(m.n, cls)}
            draggable
            keyboard={false}
            zIndexOffset={900}
            eventHandlers={{
              click: () => {
                onAim(m.id);
                onPick(m.id, false);
              },
              drag: (e) =>
                setDrag({ id: m.id, p: fit(fromLatLng(e.target.getLatLng()), width, height) }),
              dragend: (e) => {
                suppressNextClick();
                calc.move(m.id, fit(fromLatLng(e.target.getLatLng()), width, height));
                onAim(m.id);
                setDrag(null);
              },
              contextmenu: () => calc.remove(m.id),
            }}
          >
            {(m.name || s) && <Label calc={calc} m={m} s={s} />}
          </Marker>
        );
      })}
      {gun && (
        <Marker
          ref={gunRef}
          position={ll(gun)}
          icon={gunIcon(calc.weapon.icon)}
          draggable
          keyboard={false}
          zIndexOffset={1000}
          eventHandlers={{
            drag: (e) => setGunAt(fit(fromLatLng(e.target.getLatLng()), width, height)),
            dragend: (e) => {
              suppressNextClick();
              calc.place(fit(fromLatLng(e.target.getLatLng()), width, height));
              setGunAt(null);
            },
            contextmenu: () => calc.unplace(),
          }}
        >
          <Tooltip direction="top" offset={[0, -18]}>
            {tr(calc.weapon.name)}
          </Tooltip>
        </Marker>
      )}
    </>
  );
}
