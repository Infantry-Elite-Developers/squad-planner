import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { otherArc, profileFor, type Calc } from "../calc";
import { tr } from "../i18n";
import { setProbe, setSpan } from "../probe";
import { heightAxis, profile, spread, squeeze, ticks } from "../profile";
import "../profile.css";
import GraphGuide from "./GraphGuide";
import { HelpIcon } from "./Icons";

type Props = {
  calc: Calc;
  markId: string;
  gunId: string;
  phone: boolean;
  onClose: () => void;
};

const L = 48;
const R = 18;
const T = 18;
const B = 22;
const FLAG = 190;

const meters = (z: number) => `${Math.round(z)} ${tr("м")}`;
const num = ([x, y]: [number, number]) => `${x.toFixed(1)} ${y.toFixed(1)}`;

type Label = {
  text: string;
  x: number;
  y: number;
  anchor: "start" | "middle" | "end";
  cls?: string;
};

export default function Profile({ calc, markId, gunId, phone, onClose }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [cur, setCur] = useState<number | null>(null);
  const [curY, setCurY] = useState(0);
  const [help, setHelp] = useState(false);

  useEffect(
    () => () => {
      setProbe(null);
      setSpan(null);
    },
    [],
  );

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
      if (e.key !== "Escape" || help) return;
      e.stopPropagation();
      onClose();
    };
    addEventListener("keydown", onKey, true);
    return () => removeEventListener("keydown", onKey, true);
  }, [onClose, help]);

  const { marks, gun, shots, falls, grid, lands, weapon, ink, z } = calc;
  const pick = useMemo(
    () => profileFor({ marks, gun, shots, falls, grid, lands, weapon, ink }, markId, gunId),
    [marks, gun, shots, falls, grid, lands, weapon, ink, markId, gunId],
  );
  const p = useMemo(
    () =>
      pick
        ? profile({ w: pick.w, s: pick.s, gun: pick.g, target: pick.m, z, cloud: pick.cloud })
        : null,
    [pick, z],
  );
  const ax = pick?.g.x;
  const ay = pick?.g.y;
  const bx = pick?.m.x;
  const by = pick?.m.y;
  useEffect(() => {
    if (phone || ax === undefined || ay === undefined || bx === undefined || by === undefined)
      return;
    const top = root.current?.getBoundingClientRect().top ?? innerHeight;
    setSpan({ key: `${markId}:${gunId}`, a: { x: ax, y: ay }, b: { x: bx, y: by }, top });
  }, [phone, markId, gunId, ax, ay, bx, by]);
  if (!pick || !p) return null;

  const hi = pick.w.both ? (pick.m.hi ?? pick.w.high) : pick.w.high;
  const swap = otherArc(pick.w, pick.g, pick.m, hi, z);
  const W = size.w;
  const H = size.h;
  const tall = Math.max(1, H - T - B);
  const axis = heightAxis(p, tall);
  const px = (x: number) => L + (x / p.end) * Math.max(1, W - L - R);
  const py = (v: number) => T + (1 - axis.y(v)) * tall;
  const base = H - B;
  const at = (x: number) => Math.min(p.ground.length - 1, Math.max(0, Math.round(x / p.step)));
  const aim = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.min(
      p.end,
      Math.max(0, ((e.clientX - r.left - L) / Math.max(1, r.width - L - R)) * p.end),
    );
    setCur(x);
    setCurY(e.clientY - r.top);
    setProbe({ at: p.point(x), from: p.point(0), to: p.point(p.end) });
  };
  const away = () => {
    setCur(null);
    setProbe(null);
  };
  const line = (pts: [number, number][]) =>
    pts.map(([x, v], i) => `${i ? "L" : "M"}${px(x).toFixed(1)} ${py(v).toFixed(1)}`).join("");
  const path = (pts: [number, number][]) => pts.map((q, i) => `${i ? "L" : "M"}${num(q)}`).join("");
  const xs = p.ground.map((_, i) => i * p.step);
  const ground = line(xs.map((x, i) => [x, p.ground[i]]));
  const bar = (r: [number, number]) =>
    `M${px(r[0]).toFixed(1)} ${base - 3}H${Math.max(px(r[1]), px(r[0]) + 2).toFixed(1)}`;
  const air = xs.flatMap((_, i) => (p.shell[i] === null ? [] : [i]));
  const trail = p.flight;
  const fly = trail.length > 1 ? squeeze(trail, py, T + (1 - axis.top) * tall) : null;
  const sy: (number | null)[] = xs.map(() => null);
  const ys = fly
    ? fly(
        trail,
        trail.map((_, k) => (k < air.length ? p.ground[air[k]] : p.targetZ)),
      )
    : [];
  air.forEach((i, k) => (sy[i] = ys[k]));
  const flight = fly ? path(trail.map(([x], k) => [px(x), ys[k]])) : "";
  const gapY = p.gap ? (sy[at(p.gap.x)] ?? py(p.gap.shell)) : 0;
  const crown = p.tall
    ? air.reduce<[number, number] | null>((best, i) => {
        const y = sy[i] as number;
        return !best || y < best[1] ? [px(xs[i]), y] : best;
      }, null)
    : null;
  const xt = ticks(0, p.end, Math.max(4, Math.floor((W - L - R) / 110)));
  const look = { "--sp-calc": pick.ink, "--gc": pick.ink } as CSSProperties;
  const name = pick.m.name || tr("Цель {n}", { n: pick.m.n });
  const top = p.peak ? Math.round(p.peak.z - p.gunZ) : 0;
  const labels: Label[] = [
    { text: meters(p.gunZ), x: px(0) + 8, y: py(p.gunZ) - 8, anchor: "start", cls: "prof-gun" },
    {
      text: meters(p.targetZ),
      x: px(p.dist) + 11,
      y: py(p.targetZ) + 4,
      anchor: "start",
      cls: "prof-goal",
    },
  ];
  if (p.hit !== null)
    labels.push({
      text: tr("упрётся в склон"),
      x: px(p.hit),
      y: py(p.ground[at(p.hit)]) - 12,
      anchor: "middle",
      cls: "bad",
    });
  if (p.gap)
    labels.push({
      text: tr("запас {m} м", { m: Math.round(p.gap.shell - p.gap.ground) }),
      x: px(p.gap.x) + 6,
      y: (py(p.gap.ground) + gapY) / 2 + 4,
      anchor: "start",
    });
  if (p.crest)
    labels.push({
      text: meters(p.crest.z),
      x: px(p.crest.x),
      y: py(p.crest.z) - 12,
      anchor: "middle",
    });
  if (crown)
    labels.push({
      text: tr("подъём {m} м", { m: top }),
      x: crown[0],
      y: crown[1] - 11,
      anchor: "middle",
    });
  if (p.over)
    labels.push({
      text: tr("перелёт {a}–{b} м за целью", {
        a: Math.max(0, Math.round(p.over[0] - p.dist)),
        b: Math.max(0, Math.round(p.over[1] - p.dist)),
      }),
      x: px(p.over[1]),
      y: base - 9,
      anchor: "end",
    });
  const reading =
    cur === null
      ? []
      : [
          Math.round(cur - p.dist) >= 1
            ? tr("{d} м за целью", { d: Math.round(cur - p.dist) })
            : tr("{d} м от орудия", { d: Math.round(cur) }),
          tr("земля {z} м", { z: Math.round(p.ground[at(cur)]) }),
          ...(p.shell[at(cur)] === null
            ? []
            : [
                tr("снаряд на {h} м выше", {
                  h: Math.round((p.shell[at(cur)] ?? 0) - p.ground[at(cur)]),
                }),
              ]),
        ];
  const fx = cur === null ? 0 : px(cur);
  const fy = Math.max(T, Math.min(curY - 28, base - 62));
  const flag: CSSProperties =
    fx + 8 + FLAG > W - R ? { right: W - fx + 8, top: fy } : { left: fx + 8, top: fy };
  const wide = (l: Label) => l.text.length * 7 + 4;
  const left = (l: Label) =>
    l.anchor === "start" ? l.x : l.anchor === "end" ? l.x - wide(l) : l.x - wide(l) / 2;
  const lifted = spread(labels.map((l) => ({ x: left(l), y: l.y - 12, w: wide(l), h: 15 })));
  const key = [
    { on: true, text: tr("высота орудия"), cls: "k-gun" },
    { on: true, text: tr("высота цели"), cls: "k-goal" },
    { on: !!p.crest, text: tr("высота гребня"), cls: "k-mark" },
    { on: !!p.land, text: tr("попадание"), cls: "k-band" },
    { on: !!p.over, text: tr("перелёт"), cls: "k-band over" },
    { on: !!p.short, text: tr("недолёт"), cls: "k-band short" },
  ].filter((k) => k.on);

  const body = (
    <div
      ref={root}
      className={phone ? "prof phone" : "prof"}
      style={look}
      role="dialog"
      aria-label={tr("Как летит снаряд")}
    >
      <header className="prof-head">
        <b>{name}</b>
        <span className="prof-who">
          {tr("Орудие {n}: {w}", { n: pick.g.n, w: tr(pick.w.name) })}
        </span>
        {phone && (
          <span className="prof-read">
            {reading.map((t) => (
              <span key={t}>{t}</span>
            ))}
          </span>
        )}
        <button
          className="prof-help"
          title={tr("Как читать график")}
          aria-label={tr("Как читать график")}
          onClick={() => setHelp(true)}
        >
          <HelpIcon />
          {!phone && <span>{tr("Как читать график")}</span>}
        </button>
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
          onPointerLeave={(e) => e.pointerType === "mouse" && away()}
        >
          <defs>
            <clipPath id="prof-clip">
              <rect x={L} y={T} width={Math.max(1, W - L - R)} height={Math.max(1, H - T - B)} />
            </clipPath>
          </defs>
          {W > 0 && H > 0 && (
            <>
              {axis.ticks.map((v) => (
                <g key={v}>
                  <path className="prof-grid" d={`M${L} ${py(v)}H${W - R}`} />
                  <text className="prof-txt" x={L - 6} y={py(v) + 4} textAnchor="end">
                    {meters(v)}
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
                  {i === xt.length - 1 ? meters(x) : x}
                </text>
              ))}
              <g clipPath="url(#prof-clip)">
                <path
                  className="fly-ground"
                  d={`${ground}L${px(p.end)} ${base}L${px(0)} ${base}Z`}
                />
                <rect
                  className="prof-past"
                  x={px(p.dist)}
                  y={T}
                  width={Math.max(0, px(p.end) - px(p.dist))}
                  height={Math.max(0, base - T)}
                />
                {p.land && <path className="prof-band" d={bar(p.land)} />}
                {p.over && <path className="prof-band over" d={bar(p.over)} />}
                {p.short && <path className="prof-band short" d={bar(p.short)} />}
                {flight && <path className="fly-arc" d={flight} />}
              </g>
              {p.crest && (
                <path className="prof-mark" d={`M${px(p.crest.x)} ${py(p.crest.z) - 3}v-6`} />
              )}
              {p.gap && (
                <path
                  className="prof-gap"
                  d={`M${px(p.gap.x)} ${py(p.gap.ground)}V${gapY.toFixed(1)}`}
                />
              )}
              {p.hit !== null && (
                <path
                  className="fly-hit"
                  d={`M${px(p.hit) - 5} ${py(p.ground[at(p.hit)]) - 5}l10 10m0-10l-10 10`}
                />
              )}
              {cur !== null && <path className="prof-cursor" d={`M${px(cur)} ${T}V${base}`} />}
              <circle className="fly-gun" cx={px(0)} cy={py(p.gunZ)} r="4" />
              <rect
                className="fly-goal"
                x={px(p.dist) - 5}
                y={py(p.targetZ) - 5}
                width="10"
                height="10"
              />
              {labels.map((l, i) => (
                <text
                  key={`${i}:${l.text}`}
                  className={l.cls ? `prof-lbl ${l.cls}` : "prof-lbl"}
                  x={l.x}
                  y={lifted[i] + 12}
                  textAnchor={l.anchor}
                >
                  {l.text}
                </text>
              ))}
            </>
          )}
        </svg>
        {isNaN(pick.s.angle) && (
          <p className="prof-none">{swap ? `${swap.no}. ${swap.yes}` : tr("Не достать")}</p>
        )}
        {!phone && cur !== null && W > 0 && (
          <div className="prof-flag" style={flag}>
            {reading.map((t) => (
              <span key={t}>{t}</span>
            ))}
          </div>
        )}
      </div>
      <div className="prof-key">
        {key.map((k) => (
          <span key={k.text}>
            <i className={k.cls} />
            {k.text}
          </span>
        ))}
      </div>
      {help && <GraphGuide ink={pick.ink} phone={phone} onClose={() => setHelp(false)} />}
    </div>
  );
  return phone ? createPortal(body, document.body) : body;
}
