import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { arc, spreadHalf, type Fall, type Solution, type Weapon } from "../ballistics";
import type { Calc, Gun, Mark } from "../calc";
import { tr } from "../i18n";
import { setProbe } from "../probe";
import { profile, ticks } from "../profile";
import "../profile.css";

type Props = {
  calc: Calc;
  markId: string;
  gunId: string;
  phone: boolean;
  onClose: () => void;
};

type Pick = { m: Mark; g: Gun; w: Weapon; s: Solution; cloud?: Fall[]; ink: string };

export function profileFor(calc: Calc, markId: string, gunId: string): Pick | null {
  const m = calc.marks.find((t) => t.id === markId);
  if (!m) return null;
  if (calc.gun?.id === gunId) {
    const s = calc.shots.get(markId);
    if (!s) return null;
    const cloud = calc.falls.get(markId)?.cloud;
    return { m, g: calc.gun, w: calc.weapon, s, cloud, ink: calc.ink };
  }
  const row = calc.grid.get(markId)?.find((x) => x.g.id === gunId);
  if (!row) return null;
  const cloud = calc.lands.get(markId)?.find((x) => x.g.id === gunId)?.f.cloud;
  return { m, g: row.g, w: row.w, s: row.s, cloud, ink: row.g.c };
}

const L = 48;
const R = 18;
const T = 18;
const B = 22;

const meters = (z: number, d = 1) => `${z.toFixed(d)} ${tr("м")}`;

export default function Profile({ calc, markId, gunId, phone, onClose }: Props) {
  const pick = profileFor(calc, markId, gunId);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [cur, setCur] = useState<number | null>(null);

  useEffect(() => () => setProbe(null), []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) =>
      setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    addEventListener("keydown", onKey, true);
    return () => removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const w = pick?.w;
  const s = pick?.s;
  const g = pick?.g;
  const m = pick?.m;
  const cloud = pick?.cloud;
  const z = calc.z;
  const p = useMemo(
    () => (w && s && g && m ? profile({ w, s, gun: g, target: m, z, cloud }) : null),
    [w, s, g, m, z, cloud],
  );
  if (!pick || !p) return null;

  const W = size.w;
  const H = size.h;
  const px = (x: number) => L + (x / p.end) * Math.max(1, W - L - R);
  const py = (v: number) => T + ((p.hi - v) / (p.hi - p.lo)) * Math.max(1, H - T - B);
  const base = H - B;
  const at = (x: number) => Math.min(p.ground.length - 1, Math.max(0, Math.round(x / p.step)));
  const aim = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const vx = ((e.clientX - r.left) * W) / Math.max(1, r.width);
    const x = Math.min(p.end, Math.max(0, ((vx - L) / Math.max(1, W - L - R)) * p.end));
    setCur(x);
    setProbe(p.point(x));
  };
  const away = () => {
    setCur(null);
    setProbe(null);
  };
  const line = (pts: [number, number][]) =>
    pts.map(([x, v], i) => `${i ? "L" : "M"}${px(x).toFixed(1)} ${py(v).toFixed(1)}`).join("");
  const xs = p.ground.map((_, i) => i * p.step);
  const ground = line(xs.map((x, i) => [x, p.ground[i]]));
  const flight = line(
    xs.flatMap((x, i) => (p.shell[i] === null ? [] : [[x, p.shell[i]] as [number, number]])),
  );
  const strip = (r: [number, number]) =>
    line(
      xs.flatMap((x, i) => (x >= r[0] && x <= r[1] ? [[x, p.ground[i]] as [number, number]] : [])),
    );
  const half = spreadHalf(pick.w);
  const edges =
    p.peak && half > 0
      ? [-half, half].map((off) => {
          const f = arc(pick.w, pick.s, p.gunZ, off);
          const pts: [number, number][] = [];
          for (let i = 0; i < xs.length; i++) {
            const v = f(xs[i]);
            pts.push([xs[i], v]);
            if (xs[i] > 4 && v < p.ground[i]) break;
          }
          return line(pts);
        })
      : [];
  const ys = ticks(p.lo, p.hi, Math.max(3, Math.floor((H - T - B) / 45)));
  const xt = ticks(0, p.end, Math.max(4, Math.floor((W - L - R) / 110)));
  const ink = { "--sp-calc": pick.ink, "--gc": pick.ink } as CSSProperties;
  const name = pick.m.name || tr("Цель {n}", { n: pick.m.n });
  const top = p.peak ? Math.round(p.peak.z - p.gunZ) : 0;

  const body = (
    <div
      className={phone ? "prof phone" : "prof"}
      style={ink}
      role="dialog"
      aria-label={tr("Как летит снаряд")}
    >
      <header className="prof-head">
        <b>{name}</b>
        <span className="prof-who">
          {tr("Орудие {n}: {w}", { n: pick.g.n, w: tr(pick.w.name) })}
        </span>
        <span className="prof-read">
          {cur !== null && (
            <>
              <span>{tr("{d} м от орудия", { d: Math.round(cur) })}</span>
              <span>{tr("земля {z} м", { z: Math.round(p.ground[at(cur)]) })}</span>
              {p.shell[at(cur)] !== null && (
                <span>
                  {tr("снаряд на {h} м выше", {
                    h: Math.round((p.shell[at(cur)] ?? 0) - p.ground[at(cur)]),
                  })}
                </span>
              )}
            </>
          )}
        </span>
        <button className="calc-x" aria-label={tr("Закрыть")} onClick={onClose}>
          ×
        </button>
      </header>
      <div className="prof-chart" ref={box}>
        <svg
          viewBox={`0 0 ${Math.max(1, W)} ${Math.max(1, H)}`}
          aria-hidden="true"
          onPointerMove={aim}
          onPointerDown={aim}
          onPointerLeave={away}
          onPointerUp={(e) => e.pointerType !== "mouse" && away()}
        >
          <defs>
            <clipPath id="prof-clip">
              <rect x={L} y={T} width={Math.max(1, W - L - R)} height={Math.max(1, H - T - B)} />
            </clipPath>
          </defs>
          {W > 0 && H > 0 && (
            <>
              {ys.map((v) => (
                <g key={v}>
                  <path className="prof-grid" d={`M${L} ${py(v)}H${W - R}`} />
                  <text className="prof-txt" x={L - 6} y={py(v) + 4} textAnchor="end">
                    {meters(v, 0)}
                  </text>
                </g>
              ))}
              {xt.map((x, i) => (
                <text
                  key={x}
                  className="prof-txt"
                  x={px(x)}
                  y={H - 6}
                  textAnchor={i ? "middle" : "start"}
                >
                  {i === xt.length - 1 ? meters(x, 0) : x}
                </text>
              ))}
              <g clipPath="url(#prof-clip)">
                <path
                  className="fly-ground"
                  d={`${ground}L${px(p.end)} ${base}L${px(0)} ${base}Z`}
                />
                {p.land && <path className="prof-band" d={strip(p.land)} />}
                {p.over && <path className="prof-band over" d={strip(p.over)} />}
                {p.short && <path className="prof-band short" d={strip(p.short)} />}
                {edges.map((d, i) => (
                  <path key={i} className="fly-edge" d={d} />
                ))}
                {flight && <path className="fly-arc" d={flight} />}
              </g>
              {p.clipped && p.peak && (
                <text className="prof-lbl" x={px(p.peak.x)} y={T + 12} textAnchor="middle">
                  {tr("+{top} м", { top })}
                </text>
              )}
              {p.crest && (
                <>
                  <path className="prof-mark" d={`M${px(p.crest.x)} ${py(p.crest.z) - 3}v-6`} />
                  <text
                    className="prof-lbl"
                    x={px(p.crest.x)}
                    y={py(p.crest.z) - 12}
                    textAnchor="middle"
                  >
                    {meters(p.crest.z, 0)}
                  </text>
                </>
              )}
              {p.gap && (
                <>
                  <path
                    className="prof-gap"
                    d={`M${px(p.gap.x)} ${py(p.gap.ground)}V${py(p.gap.shell)}`}
                  />
                  <text
                    className="prof-lbl"
                    x={px(p.gap.x) + 6}
                    y={(py(p.gap.ground) + py(p.gap.shell)) / 2 + 4}
                  >
                    {tr("запас {m} м", { m: Math.round(p.gap.shell - p.gap.ground) })}
                  </text>
                </>
              )}
              {p.hit !== null && (
                <>
                  <path
                    className="fly-hit"
                    d={`M${px(p.hit) - 5} ${py(p.ground[at(p.hit)]) - 5}l10 10m0-10l-10 10`}
                  />
                  <text
                    className="prof-lbl bad"
                    x={px(p.hit)}
                    y={py(p.ground[at(p.hit)]) - 12}
                    textAnchor="middle"
                  >
                    {tr("упрётся в склон")}
                  </text>
                </>
              )}
              {p.over && (
                <text
                  className="prof-lbl"
                  x={px(p.over[1])}
                  y={py(p.ground[at(p.over[1])]) + 18}
                  textAnchor="end"
                >
                  {tr("перелёт {a}–{b} м за целью", {
                    a: Math.max(0, Math.round(p.over[0] - p.dist)),
                    b: Math.max(0, Math.round(p.over[1] - p.dist)),
                  })}
                </text>
              )}
              {cur !== null && <path className="prof-cursor" d={`M${px(cur)} ${T}V${base}`} />}
              <circle className="fly-gun" cx={px(0)} cy={py(p.gunZ)} r="4" />
              <text className="prof-lbl prof-gun" x={px(0) + 8} y={py(p.gunZ) - 8}>
                {meters(p.gunZ)}
              </text>
              <rect
                className="fly-goal"
                x={px(p.dist) - 5}
                y={py(p.targetZ) - 5}
                width="10"
                height="10"
              />
              <text
                className="prof-lbl prof-goal"
                x={px(p.dist)}
                y={py(p.targetZ) - 12}
                textAnchor="middle"
              >
                {meters(p.targetZ)}
              </text>
            </>
          )}
        </svg>
      </div>
    </div>
  );
  return phone ? createPortal(body, document.body) : body;
}
