import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { INVITE, LEADER, TEAM, type Person } from "../../shared/credits";
import { tr } from "../i18n";
import "../credits.css";

const GLYPHS = "ABCDEFGHKLMNPRSTVXZ0123456789#/<>[]";
const SWEEP = 7;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Scramble({ text, delay }: { text: string; delay: number }) {
  const [out, setOut] = useState(() => (calm() ? text : ""));
  useEffect(() => {
    if (calm()) return;
    let raf = 0;
    const t0 = performance.now() + delay;
    const step = (now: number) => {
      const k = (now - t0) / 650;
      const n = Math.floor(k * text.length);
      setOut(
        k < 0
          ? ""
          : [...text]
              .map((c, i) => (i < n || c === " " ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0]))
              .join(""),
      );
      if (n < text.length) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [text, delay]);
  return <>{out}</>;
}

type Face = { name: string | null; avatar: string | null };

const PLAY = "M8 5.5v13l10.5-6.5z";

function Card({ p, i, face, lead }: { p: Person; i: number; face?: Face; lead?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const tilt = (e: PointerEvent) => {
    const el = ref.current!;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--rx", `${(0.5 - y) * 16}deg`);
    el.style.setProperty("--ry", `${(x - 0.5) * 20}deg`);
    el.style.setProperty("--gx", `${x * 100}%`);
    el.style.setProperty("--gy", `${y * 100}%`);
  };
  const rest = () => {
    ref.current!.style.setProperty("--rx", "0deg");
    ref.current!.style.setProperty("--ry", "0deg");
  };
  const src = face?.avatar && `${face.avatar}?size=256`;
  const name = face?.name?.replace(/^\[PE\]\s*/i, "") || p.name;
  return (
    <div className="cr-slot" style={{ "--i": i } as CSSProperties}>
      <div className={lead ? "cr-card cr-lead" : "cr-card"} ref={ref} onPointerMove={tilt} onPointerLeave={rest}>
        {["tl", "tr", "bl", "br"].map((c) => (
          <span key={c} className={`cr-c ${c}`} />
        ))}
        <div className="cr-frame">
          <i className="cr-ring" />
          <i className="cr-ring b" />
          {src ? <img src={src} alt="" /> : <b className="cr-ini">{name.slice(0, 2)}</b>}
        </div>
        <div className="cr-info">
          <div className="cr-label">{tr("Позывной")}</div>
          <div className="cr-name">
            <Scramble text={name} delay={1100 + i * 160} />
          </div>
          <div className="cr-role">{tr(p.role)}</div>
          {p.work.length > 0 && (
            <ul className="cr-work">
              {p.work.map((w, k) => (
                <li key={w} style={{ "--k": k } as CSSProperties}>
                  {tr(w)}
                </li>
              ))}
            </ul>
          )}
          {p.links && (
            <div className="cr-links">
              {p.links.map((l) => (
                <a key={l.kind} className={`cr-${l.kind}`} href={l.url} target="_blank" rel="noreferrer">
                  {l.kind === "youtube" ? (
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d={PLAY} />
                    </svg>
                  ) : (
                    <i />
                  )}
                  {l.kind === "youtube" ? "YouTube" : "Twitch"}
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Credits({ onClose }: { onClose: () => void }) {
  const [faces, setFaces] = useState<Record<string, Face>>({});
  const [out, setOut] = useState(false);
  const dust = useMemo(
    () =>
      Array.from({ length: 28 }, () => ({
        "--x": `${Math.random() * 100}%`,
        "--dx": `${(Math.random() - 0.5) * 120}px`,
        "--d": `${7 + Math.random() * 9}s`,
        "--w": `${-Math.random() * 14}s`,
      })) as CSSProperties[],
    [],
  );
  const blips = useMemo(
    () =>
      Array.from({ length: 7 }, () => {
        const a = Math.random() * 360;
        const r = 10 + Math.random() * 32;
        const rad = (a * Math.PI) / 180;
        return {
          left: `calc(50% + ${r * Math.sin(rad)}vmax)`,
          top: `calc(42% - ${r * Math.cos(rad)}vmax)`,
          animationDelay: `${(a / 360) * SWEEP}s`,
        };
      }) as CSSProperties[],
    [],
  );

  useEffect(() => {
    fetch("/api/credits")
      .then((r) => (r.ok ? r.json() : {}))
      .then(setFaces, () => undefined);
  }, []);

  const close = () => {
    setOut(true);
    setTimeout(onClose, calm() ? 0 : 260);
  };
  const shut = useRef(close);
  shut.current = close;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && shut.current();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return createPortal(
    <div className={out ? "credits out" : "credits"} role="dialog" aria-modal="true" onMouseDown={close}>
      <div className="cr-bg">
        <div className="cr-radar" />
        <div className="cr-blips">
          {blips.map((s, i) => (
            <i key={i} style={s} />
          ))}
        </div>
        <div className="cr-floor" />
        <div className="cr-dust">
          {dust.map((s, i) => (
            <i key={i} style={s} />
          ))}
        </div>
      </div>
      <div className="cr-scan" />
      <button className="cr-close" aria-label={tr("Закрыть")} onClick={close}>
        ✕
      </button>
      <div className="cr-body" onMouseDown={(e) => e.stopPropagation()}>
        <div className="cr-kicker">Squad Planner</div>
        <h1 className="cr-title">
          <span className="cr-tag">[PE]</span> <Scramble text={tr("Пех Элита")} delay={350} />
        </h1>
        <div className="cr-sub">{tr("Кто это сделал")}</div>
        <h2 className="cr-sect">{tr("Командование")}</h2>
        <div className="cr-team">
          <Card p={LEADER} i={0} face={faces[LEADER.id]} lead />
        </div>
        <h2 className="cr-sect">{tr("Разработка")}</h2>
        <div className="cr-team">
          {TEAM.map((p, i) => (
            <Card key={p.name} p={p} i={i + 1} face={p.id ? faces[p.id] : undefined} />
          ))}
        </div>
        {INVITE && (
          <a className="cr-discord" href={INVITE} target="_blank" rel="noreferrer">
            <i className="radar-ic" />
            {tr("Наш Discord-сервер")}
            <span>→</span>
          </a>
        )}
        <div className="cr-foot">[PE] 2026</div>
      </div>
    </div>,
    document.body,
  );
}
