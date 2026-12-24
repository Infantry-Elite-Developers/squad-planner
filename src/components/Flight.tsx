import { useState, type CSSProperties } from "react";
import { arc, blocked, flight, spreadHalf, type Solution, type Weapon } from "../ballistics";
import { arrival, type Calc, type Falls, type Mark } from "../calc";
import { tr } from "../i18n";
import type { Point } from "../map/coords";

const W = 280;
const SIDE = 10;
const TOP = 16;
const BOTTOM = 16;
const MIN = 48;
const MAX = 150;
const FIT = 100;
const NEAR = 110;

type Props = {
  calc: Calc;
  w: Weapon;
  gun: Point;
  m: Mark;
  s: Solution;
  falls?: Falls;
  hi: boolean;
  id: string;
  ink?: string;
  onOpen?: () => void;
};

const deg = (r: number) => (r * 180) / Math.PI;
const meters = (z: number, d = 1) => `${z.toFixed(d)} ${tr("м")}`;

export default function Flight({ calc, w, gun, m, s, falls, hi, id, ink, onOpen }: Props) {
  const [near, setNear] = useState(false);
  const [tall, setTall] = useState(false);
  const dist = Math.max(s.dist, 1);
  const ok = !isNaN(s.angle);
  const ground0 = calc.z(gun);
  const along = (x: number) =>
    calc.z({ x: gun.x + ((m.x - gun.x) * x) / dist, y: gun.y + ((m.y - gun.y) * x) / dist });
  const at = arc(w, s, ground0);

  const n = Math.min(400, Math.max(48, Math.round(dist / 4)));
  const full = Array.from({ length: n + 1 }, (_, i) => along((dist * i) / n));
  const air = ok ? flight(w, s, ground0, n) : [];
  const hitAt = blocked(air, full);
  const hit = hitAt > 0 ? (dist * hitAt) / n : -1;

  const win = Math.min(Math.max(dist * 0.25, 40), 200);
  const x0 = near ? Math.max(0, dist - win) : 0;
  const x1 = near ? dist + win * 0.4 : dist;
  const k = near ? 96 : n;
  const xs = Array.from({ length: k + 1 }, (_, i) => x0 + ((x1 - x0) * i) / k);
  const ground = near ? xs.map(along) : full;
  const flyXs = ok ? [...xs.filter((x) => x < dist), dist] : [];
  const fly = flyXs.map(at);

  let sx = (W - 2 * SIDE) / (x1 - x0);
  let sy = sx;
  let lo: number;
  let h: number;
  const flat = !near && (Math.max(...ground, ...fly) - Math.min(...ground, ...fly)) * sx < FIT / 2;
  if (near) {
    h = NEAR;
    lo = Math.max(Math.min(...ground) - 4, along(dist) - (0.6 * NEAR) / sy);
  } else {
    lo = Math.min(...ground, ...fly);
    const span = Math.max(1, Math.max(...ground, ...fly) - lo);
    h = span * sy;
    if (tall && flat) {
      h = FIT;
      sy = FIT / span;
    } else if (h > MAX) {
      h = MAX;
      sx = sy = MAX / span;
    } else h = Math.max(h, MIN);
  }
  const ox = (W - (x1 - x0) * sx) / 2;
  const H = TOP + h + BOTTOM;
  const px = (x: number) => ox + (x - x0) * sx;
  const py = (z: number) => TOP + h - (z - lo) * sy;
  const line = (pts: [number, number][]) =>
    pts.map(([x, z], i) => `${i ? "L" : "M"}${px(x).toFixed(1)} ${py(z).toFixed(1)}`).join("");
  const groundPath = line(xs.map((x, i) => [x, ground[i]]));
  const cut = hit > 0 ? hit : Infinity;
  const flyPts: [number, number][] = flyXs.map((x, i) => [x, fly[i]]);
  const solid = line([
    ...flyPts.filter(([x]) => x < cut),
    ...(cut < x1 ? [[cut, at(cut)]] : []),
  ] as [number, number][]);
  const faded =
    hit > 0
      ? line([...(cut > x0 ? [[cut, at(cut)]] : []), ...flyPts.filter(([x]) => x >= cut)] as [
          number,
          number,
        ][])
      : "";
  const half = spreadHalf(w);
  const edges =
    ok && half > 0
      ? [-half, half].flatMap((off) => {
          const f = arc(w, s, ground0, off);
          let land = 4;
          while (land < x1 && f(land) >= along(land)) land += 4;
          if (land <= x0) return [];
          return [line([...xs.filter((x) => x < land), Math.min(land, x1)].map((x) => [x, f(x)]))];
        })
      : [];

  const f = falls;
  const b = (s.bearing * Math.PI) / 180;
  const land = (f?.outer ?? []).filter((p) => p.ok);
  const size = (u: Point) => {
    const d = land.map((p) => (p.x - m.x) * u.x + (p.y - m.y) * u.y);
    return Math.max(...d) - Math.min(...d);
  };
  const wide = land.length > 2 ? size({ x: Math.cos(b), y: Math.sin(b) }) : s.across;
  const deep = land.length > 2 ? size({ x: Math.sin(b), y: -Math.cos(b) }) : s.along;
  const z1 = calc.z(m);
  const peak = ok ? air.indexOf(Math.max(...air)) : 0;
  const top = ok ? Math.round(air[peak] - ground0) : 0;
  const launch = deg(s.angle) + w.tilt;
  const fall = ok ? Math.round(deg(Math.atan(-(at(dist + 0.5) - at(dist - 0.5))))) : 0;
  const stretch = Math.round(sy / sx);
  const got = arrival(w, falls);
  const showHit = hit > 0 && hit >= x0 && hit <= x1;
  const big = calc.heights ? onOpen : undefined;
  return (
    <div className="calc-fly" style={ink ? ({ "--sp-calc": ink } as CSSProperties) : undefined}>
      <div className="fly-modes">
        <button className={near ? "mv" : "mv active"} onClick={() => setNear(false)}>
          {tr("Весь полёт")}
        </button>
        <button className={near ? "mv active" : "mv"} onClick={() => setNear(true)}>
          {tr("У цели")}
        </button>
        {big && (
          <button className="mv" onClick={big}>
            {tr("Крупно")}
          </button>
        )}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={tr("Как летит снаряд")}
        className={big ? "fly-open" : undefined}
        onClick={big}
      >
        <defs>
          <clipPath id={`fly-${id}`}>
            <rect x="0" y={TOP} width={W} height={h} />
          </clipPath>
        </defs>
        <g clipPath={`url(#fly-${id})`}>
          <path
            className="fly-ground"
            d={`${groundPath}L${px(x1)} ${TOP + h}L${px(x0)} ${TOP + h}Z`}
          />
          {edges.map((d, i) => (
            <path key={i} className="fly-edge" d={d} />
          ))}
          {ok && solid && <path className="fly-arc" d={solid} />}
          {ok && faded && <path className="fly-arc fly-past" d={faded} />}
        </g>
        <path className="fly-axis" d={`M${px(x0)} ${TOP + h}H${px(x1)}`} />
        {showHit && (
          <path className="fly-hit" d={`M${px(hit) - 4} ${py(at(hit)) - 4}l8 8m0-8l-8 8`} />
        )}
        {x0 === 0 && <circle className="fly-gun" cx={px(0)} cy={py(ground0)} r="3.5" />}
        <rect className="fly-goal" x={px(dist) - 4} y={py(along(dist)) - 4} width="8" height="8" />
        {!near && ok && peak > 0 && peak < n && (
          <>
            <circle className="fly-peak" cx={px((dist * peak) / n)} cy={py(air[peak])} r="2" />
            <text
              className="fly-txt"
              x={px((dist * peak) / n)}
              y={py(air[peak]) - 5}
              textAnchor="middle"
            >
              {tr("+{top} м", { top })}
            </text>
          </>
        )}
        {!near && ok && (
          <text className="fly-txt fly-ang" x={px(0) + 7} y={py(ground0) - 6}>
            {launch.toFixed(1)}°
          </text>
        )}
        {near && ok && (
          <text className="fly-txt fly-ang" x={SIDE} y={TOP + 10}>
            {tr("падает под {a}°", { a: fall })}
          </text>
        )}
        <text className="fly-txt" x={px(x0)} y={H - 4}>
          {Math.round(x0)}
        </text>
        <text className="fly-txt" x={px(x1)} y={H - 4} textAnchor="end">
          {Math.round(x1)} {tr("м")}
        </text>
        {stretch >= 2 && (
          <text className="fly-txt" x={W - SIDE} y={11} textAnchor="end">
            {tr("высота ×{n}", { n: stretch })}
          </text>
        )}
      </svg>
      {flat && (
        <button className="fly-tall" aria-pressed={tall} onClick={() => setTall(!tall)}>
          {tall ? tr("Показать в масштабе 1:1") : tr("Растянуть по высоте")}
        </button>
      )}
      <dl className="fly-data">
        <dt>{tr("Высота орудия")}</dt>
        <dd>{meters(ground0)}</dd>
        <dt>{tr("Высота цели")}</dt>
        <dd>{meters(z1)}</dd>
        <dt>{tr("Разница высот")}</dt>
        <dd>
          {z1 - ground0 > 0 ? "+" : ""}
          {meters(z1 - ground0)}
        </dd>
        {ok && (
          <>
            <dt>{tr("Подъём снаряда")}</dt>
            <dd>{meters(top, 0)}</dd>
            {wide > 0 && (
              <>
                <dt>{tr("Разброс поперёк")}</dt>
                <dd>{meters(wide, 0)}</dd>
                <dt>{tr("Разброс вдоль")}</dt>
                <dd>{meters(deep, 0)}</dd>
              </>
            )}
            <dt>{tr("У цели")}</dt>
            <dd>{got.count}</dd>
          </>
        )}
      </dl>
      {hit > 0 && (
        <p className="fly-warn">
          {w.both && !hi
            ? tr("По пути склон, снаряд может в него упереться. Попробуй навесом")
            : tr("По пути склон, снаряд может в него упереться")}
        </p>
      )}
      {edges.length > 0 && (
        <p className="muted">{tr("Пунктир: самый низкий и самый высокий снаряд в разбросе")}</p>
      )}
      <p className="muted">
        {calc.heights
          ? tr("Рельеф по карте высот, дома и деревья не учтены")
          : tr("Высот для этой карты нет, земля нарисована ровной")}
      </p>
    </div>
  );
}
