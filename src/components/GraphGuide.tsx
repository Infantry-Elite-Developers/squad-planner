import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { tr } from "../i18n";

type Pt = [number, number];
type Arc = (u: number) => Pt;
type Scene = { title: string; text: string; still: number; draw: (t: number) => ReactNode };

const BASE = 140;
const LOOP = 4000;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const d = (pts: Pt[]) =>
  pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
const at = (g: Pt[], x: number) => {
  for (let i = 1; i < g.length; i++)
    if (x <= g[i][0]) {
      const [x0, y0] = g[i - 1];
      const [x1, y1] = g[i];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  return g[g.length - 1][1];
};
const on = (g: Pt[], x: number): Pt => [x, at(g, x)];
const arc =
  (a: Pt, b: Pt, h: number): Arc =>
  (u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - 4 * h * u * (1 - u)];
const trace = (f: Arc, end: number) => d(Array.from({ length: 41 }, (_, k) => f((end * k) / 40)));
const fall = (f: Arc, g: Pt[]) => {
  for (let u = 0.05; u < 2; u += 0.002) {
    const [x, y] = f(u);
    if (y >= at(g, x)) return u;
  }
  return 2;
};
const bar = (a: number, b: number) =>
  `M${a.toFixed(1)} ${BASE - 3}H${Math.max(b, a + 2).toFixed(1)}`;

function Ground({ g }: { g: Pt[] }) {
  return (
    <path className="fly-ground" d={`${d(g)}L${g[g.length - 1][0]} ${BASE}L${g[0][0]} ${BASE}Z`} />
  );
}

function Flight({ f, k, end = 1 }: { f: Arc; k: number; end?: number }) {
  const [x, y] = f(k * end);
  return (
    <>
      <path className="fly-arc g-ghost" d={trace(f, end)} />
      <path className="fly-arc g-trail" d={trace(f, k * end)} />
      {k > 0 && k < 1 && <circle className="g-shell" cx={x} cy={y} r="3" />}
    </>
  );
}

function Ends({ gun, goal }: { gun: Pt; goal: Pt }) {
  return (
    <>
      <circle className="fly-gun" cx={gun[0]} cy={gun[1]} r="4" />
      <rect className="fly-goal" x={goal[0] - 5} y={goal[1] - 5} width="10" height="10" />
    </>
  );
}

function Label({
  x,
  y,
  text,
  anchor = "middle",
  bad,
}: {
  x: number;
  y: number;
  text: string;
  anchor?: "start" | "middle" | "end";
  bad?: boolean;
}) {
  return (
    <text className={bad ? "prof-lbl bad" : "prof-lbl"} x={x} y={y} textAnchor={anchor}>
      {text}
    </text>
  );
}

const FLAT: Pt[] = [
  [8, 126],
  [60, 121],
  [110, 127],
  [170, 119],
  [230, 124],
  [312, 122],
];
const GUN1 = on(FLAT, 24);
const AIM1 = on(FLAT, 276);
const HIGH = arc(GUN1, AIM1, 104);
const LOW = arc(GUN1, AIM1, 30);

const RIDGE: Pt[] = [
  [8, 128],
  [80, 125],
  [150, 112],
  [196, 70],
  [226, 100],
  [256, 121],
  [312, 123],
];
const GUN2 = on(RIDGE, 24);
const AIM2 = on(RIDGE, 284);
const PEAK = 196;
const SPAN = (PEAK - GUN2[0]) / (AIM2[0] - GUN2[0]);
const CLEAR = arc(
  GUN2,
  AIM2,
  (GUN2[1] + (AIM2[1] - GUN2[1]) * SPAN - (70 - 26)) / (4 * SPAN * (1 - SPAN)),
);
const CLIP = arc(GUN2, AIM2, 46);
const STOP = fall(CLIP, RIDGE);
const OVER = CLEAR(SPAN)[1];

const EDGE: Pt[] = [
  [8, 128],
  [70, 124],
  [130, 112],
  [190, 102],
  [238, 100],
  [252, 110],
  [270, 128],
  [312, 133],
];
const GUN3 = on(EDGE, 24);
const AIM3 = on(EDGE, 220);
const AIM = arc(GUN3, AIM3, 62);
const SHOTS = [-18, -9, 0, 9, 22, 30].map((o) => {
  const f = arc(GUN3, [220 + o, AIM3[1]], 62);
  const end = fall(f, EDGE);
  return { f, end, x: f(end)[0] };
});
const LIP = 241;

const CURVE: Pt[] = [
  [0, 126],
  [0.2, 122],
  [0.38, 110],
  [0.52, 116],
  [0.72, 121],
  [1, 117],
];

function cursor(t: number, map: boolean) {
  const w = map ? 204 : 312;
  const g = CURVE.map(([f, y]): Pt => [8 + f * (w - 8), y]);
  const gun = on(g, 8 + 0.05 * (w - 8));
  const goal = on(g, 8 + 0.78 * (w - 8));
  const f = arc(gun, goal, 56);
  const cx = gun[0] + (g[g.length - 1][0] - gun[0]) * clamp(t / 0.85);
  const m = 700 / (goal[0] - gun[0]);
  const ground = at(g, cx);
  const u = (cx - gun[0]) / (goal[0] - gun[0]);
  const past = Math.round((cx - goal[0]) * m);
  const lines = [
    past >= 1
      ? tr("{d} м за целью", { d: past })
      : tr("{d} м от орудия", { d: Math.round((cx - gun[0]) * m) }),
    tr("земля {z} м", { z: Math.round((BASE - ground) * 2) }),
    ...(u <= 1 ? [tr("снаряд на {h} м выше", { h: Math.round((ground - f(u)[1]) * 6) })] : []),
  ];
  const fw = 104;
  const fx = cx + 6 + fw > w ? cx - 6 - fw : cx + 6;
  const a: Pt = [230, 118];
  const b: Pt = [292, 34];
  const reach = (g[g.length - 1][0] - gun[0]) / (goal[0] - gun[0]);
  const ring: Pt = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  return (
    <>
      <Ground g={g} />
      <path className="fly-arc" d={trace(f, 1)} />
      <path className="prof-cursor" d={`M${cx.toFixed(1)} ${map ? 8 : 24}V${BASE}`} />
      <Ends gun={gun} goal={goal} />
      {!map && (
        <text className="g-flag-t" x="8" y="16">
          {lines.map((l, k) => (
            <tspan key={l} dx={k ? 12 : 0}>
              {l}
            </tspan>
          ))}
        </text>
      )}
      {map && (
        <>
          <rect className="g-flag" x={fx} y={6} width={fw} height={lines.length * 13 + 8} rx="3" />
          <text className="g-flag-t" x={fx + 7} y={6}>
            {lines.map((l) => (
              <tspan key={l} x={fx + 7} dy="13">
                {l}
              </tspan>
            ))}
          </text>
          <rect className="g-map" x="216" y="10" width="96" height="124" rx="4" />
          <path
            className="g-track"
            d={`M${a[0]} ${a[1]}L${a[0] + (b[0] - a[0]) * reach} ${a[1] + (b[1] - a[1]) * reach}`}
          />
          <Ends gun={a} goal={b} />
          <circle className="g-ring" cx={ring[0]} cy={ring[1]} r="6" />
        </>
      )}
    </>
  );
}

const scenes = (phone: boolean): Scene[] => [
  {
    title: tr("Навесом и настилом"),
    text: tr(
      "Навесом снаряд уходит высоко и падает круто, настилом летит ниже и прилетает быстрее.",
    ),
    still: 1,
    draw: (t) => (
      <>
        <Ground g={FLAT} />
        <Flight f={HIGH} k={clamp(t / 0.8)} />
        <Flight f={LOW} k={clamp(t / 0.4)} />
        <Label x={150} y={HIGH(0.5)[1] - 8} text={tr("навесом")} />
        <Label x={150} y={LOW(0.5)[1] - 8} text={tr("настилом")} />
        <Ends gun={GUN1} goal={AIM1} />
      </>
    ),
  },
  {
    title: tr("Гребень и запас"),
    text: tr(
      "Низкая дуга может упереться в гребень. Запас показывает, сколько метров между снарядом и гребнем.",
    ),
    still: 1,
    draw: (t) => {
      const low = clamp(t / 0.35);
      const high = clamp((t - 0.4) / 0.45);
      const [hx, hy] = CLIP(STOP);
      return (
        <>
          <Ground g={RIDGE} />
          <Flight f={CLIP} k={low} end={STOP} />
          <Flight f={CLEAR} k={high} />
          {low >= 1 && (
            <>
              <path className="fly-hit" d={`M${hx - 5} ${hy - 5}l10 10m0-10l-10 10`} />
              <Label x={hx - 8} y={hy + 16} text={tr("упрётся в склон")} anchor="end" bad />
            </>
          )}
          {high >= SPAN && (
            <>
              <path className="prof-gap" d={`M${PEAK} 70V${OVER.toFixed(1)}`} />
              <Label
                x={PEAK + 7}
                y={(70 + OVER) / 2 + 4}
                text={tr("запас {m} м", { m: 14 })}
                anchor="start"
              />
            </>
          )}
          <Ends gun={GUN2} goal={AIM2} />
        </>
      );
    },
  },
  {
    title: tr("Цель на склоне"),
    text: tr(
      "Если цель на краю склона, мины, что легли чуть дальше, падают ниже по склону. Это перелёт, бледная полоска внизу.",
    ),
    still: 1,
    draw: (t) => {
      const fly = SHOTS.map((s, k) => ({ ...s, q: clamp((t - k * 0.08) / 0.4) }));
      const down = fly.filter((s) => s.q >= 1);
      const hit = down.filter((s) => s.x <= LIP).map((s) => s.x);
      const over = down.filter((s) => s.x > LIP).map((s) => s.x);
      return (
        <>
          <Ground g={EDGE} />
          <path className="fly-arc g-ghost" d={trace(AIM, 1)} />
          {fly.map((s, k) => {
            if (s.q <= 0 || s.q >= 1) return null;
            const [x, y] = s.f(s.q * s.end);
            return <circle key={k} className="g-shell" cx={x} cy={y} r="2.5" />;
          })}
          {hit.length > 0 && (
            <path className="prof-band" d={bar(Math.min(...hit), Math.max(...hit))} />
          )}
          {over.length > 0 && (
            <>
              <path className="prof-band over" d={bar(Math.min(...over), Math.max(...over))} />
              <Label x={Math.max(...over) + 4} y={BASE - 9} text={tr("перелёт")} anchor="start" />
            </>
          )}
          <Ends gun={GUN3} goal={AIM3} />
        </>
      );
    },
  },
  phone
    ? {
        title: tr("Курсор"),
        text: tr(
          "Веди пальцем по графику: в шапке видно расстояние, землю и высоту снаряда в этом месте.",
        ),
        still: 0.45,
        draw: (t) => cursor(t, false),
      }
    : {
        title: tr("Курсор и карта"),
        text: tr(
          "Веди мышью по графику: в плашке расстояние, земля и высота снаряда, а кольцо на карте показывает это место.",
        ),
        still: 0.45,
        draw: (t) => cursor(t, true),
      },
];

type Props = { ink: string; phone: boolean; onClose: () => void };

export default function GraphGuide({ ink, phone, onClose }: Props) {
  const [i, setI] = useState(0);
  const [t, setT] = useState(0);
  const go = useRef<HTMLButtonElement>(null);
  const from = useRef<number | null>(null);
  const list = scenes(phone);
  const last = list.length - 1;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const turn = (k: number) => setI((v) => Math.min(last, Math.max(0, v + k)));

  useEffect(() => {
    go.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") setI((v) => Math.min(last, v + 1));
      else if (e.key === "ArrowLeft") setI((v) => Math.max(0, v - 1));
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    addEventListener("keydown", onKey, true);
    return () => removeEventListener("keydown", onKey, true);
  }, [onClose, last]);

  useEffect(() => {
    if (still) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      setT(((now - start) % LOOP) / LOOP);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [i, still]);

  const press = (e: PointerEvent) => {
    from.current = e.clientX;
  };
  const lift = (e: PointerEvent) => {
    if (from.current === null) return;
    const dx = e.clientX - from.current;
    from.current = null;
    if (Math.abs(dx) > 40) turn(dx < 0 ? 1 : -1);
  };

  const s = list[i];
  return createPortal(
    <div className="backdrop" onMouseDown={onClose}>
      <div
        className="dialog prof-guide"
        role="dialog"
        aria-modal="true"
        aria-label={tr("Как читать график")}
        style={{ "--sp-calc": ink, "--gc": ink } as CSSProperties}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div
          className="prof-guide-stage"
          onPointerDown={press}
          onPointerUp={lift}
          onPointerCancel={() => (from.current = null)}
        >
          <svg viewBox="0 0 320 150" aria-hidden="true">
            {s.draw(still ? s.still : t)}
          </svg>
        </div>
        <span className="prof-guide-n">
          {i + 1} / {list.length}
        </span>
        <h3>{s.title}</h3>
        <p>{s.text}</p>
        <div className="dialog-actions">
          {i > 0 && <button onClick={() => turn(-1)}>{tr("Назад")}</button>}
          <button ref={go} className="primary" onClick={i === last ? onClose : () => turn(1)}>
            {i === last ? tr("Понятно") : tr("Далее")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
