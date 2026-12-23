import type { CSSProperties } from "react";
import { arc, blocked, flight, spreadHalf, type Solution, type Weapon } from "../ballistics";
import type { Calc, Mark } from "../calc";
import { tr } from "../i18n";
import type { Point } from "../map/coords";

const W = 280;
const SIDE = 10;
const TOP = 16;
const BOTTOM = 16;
const MIN = 48;
const MAX = 150;

type Props = {
  calc: Calc;
  w: Weapon;
  gun: Point;
  m: Mark;
  s: Solution;
  hi: boolean;
  id: string;
  ink?: string;
  onOpen?: () => void;
};

const deg = (r: number) => (r * 180) / Math.PI;

export default function Flight({ calc, w, gun, m, s, hi, id, ink, onOpen }: Props) {
  const dist = Math.max(s.dist, 1);
  const ok = !isNaN(s.angle);
  const ground0 = calc.z(gun);
  const along = (x: number) =>
    calc.z({ x: gun.x + ((m.x - gun.x) * x) / dist, y: gun.y + ((m.y - gun.y) * x) / dist });
  const at = arc(w, s, ground0);

  const n = Math.min(400, Math.max(48, Math.round(dist / 4)));
  const xs = Array.from({ length: n + 1 }, (_, i) => (dist * i) / n);
  const ground = xs.map(along);
  const air = ok ? flight(w, s, ground0, n) : [];
  const hitAt = blocked(air, ground);
  const hit = hitAt > 0 ? (dist * hitAt) / n : -1;
  const fly = ok ? xs.map(at) : [];

  const lo = Math.min(...ground, ...fly);
  const span = Math.max(1, Math.max(...ground, ...fly) - lo);
  let sx = (W - 2 * SIDE) / dist;
  let h = span * sx;
  if (h > MAX) {
    h = MAX;
    sx = MAX / span;
  } else h = Math.max(h, MIN);
  const ox = (W - dist * sx) / 2;
  const H = TOP + h + BOTTOM;
  const px = (x: number) => ox + x * sx;
  const py = (z: number) => TOP + h - (z - lo) * sx;
  const line = (pts: [number, number][]) =>
    pts.map(([x, z], i) => `${i ? "L" : "M"}${px(x).toFixed(1)} ${py(z).toFixed(1)}`).join("");
  const groundPath = line(xs.map((x, i) => [x, ground[i]]));
  const cut = hit > 0 ? hit : Infinity;
  const flyPts: [number, number][] = ok ? xs.map((x, i) => [x, fly[i]]) : [];
  const solid = line([
    ...flyPts.filter(([x]) => x < cut),
    ...(cut < dist ? [[cut, at(cut)]] : []),
  ] as [number, number][]);
  const faded =
    hit > 0
      ? line([[cut, at(cut)], ...flyPts.filter(([x]) => x >= cut)] as [number, number][])
      : "";
  const half = spreadHalf(w);
  const edges =
    ok && half > 0
      ? [-half, half].flatMap((off) => {
          const f = arc(w, s, ground0, off);
          let land = 4;
          while (land < dist && f(land) >= along(land)) land += 4;
          return [
            line([...xs.filter((x) => x < land), Math.min(land, dist)].map((x) => [x, f(x)])),
          ];
        })
      : [];

  const peak = ok ? air.indexOf(Math.max(...air)) : 0;
  const top = ok ? Math.round(air[peak] - ground0) : 0;
  const launch = deg(s.angle) + w.tilt;
  const big = calc.heights ? onOpen : undefined;
  return (
    <div className="calc-fly" style={ink ? ({ "--sp-calc": ink } as CSSProperties) : undefined}>
      {big && (
        <button className="fly-big" onClick={big}>
          {tr("Крупно")}
        </button>
      )}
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
            d={`${groundPath}L${px(dist)} ${TOP + h}L${px(0)} ${TOP + h}Z`}
          />
          {edges.map((d, i) => (
            <path key={i} className="fly-edge" d={d} />
          ))}
          {ok && solid && <path className="fly-arc" d={solid} />}
          {ok && faded && <path className="fly-arc fly-past" d={faded} />}
        </g>
        <path className="fly-axis" d={`M${px(0)} ${TOP + h}H${px(dist)}`} />
        {hit > 0 && (
          <path className="fly-hit" d={`M${px(hit) - 4} ${py(at(hit)) - 4}l8 8m0-8l-8 8`} />
        )}
        <circle className="fly-gun" cx={px(0)} cy={py(ground0)} r="3.5" />
        <rect className="fly-goal" x={px(dist) - 4} y={py(along(dist)) - 4} width="8" height="8" />
        {ok && peak > 0 && peak < n && (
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
        {ok && (
          <text className="fly-txt fly-ang" x={px(0) + 7} y={py(ground0) - 6}>
            {launch.toFixed(1)}°
          </text>
        )}
        <text className="fly-txt" x={px(0)} y={H - 4}>
          0
        </text>
        <text className="fly-txt" x={px(dist)} y={H - 4} textAnchor="end">
          {Math.round(dist)} {tr("м")}
        </text>
      </svg>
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
