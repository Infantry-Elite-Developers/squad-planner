import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { LEADER, TEAM, type Person } from "../../shared/credits";
import { tr } from "../i18n";
import "../credits.css";

const SWEEP = 7;
const GAP = 28;

type Contact = { x: number; y: number; vx: number; vy: number; at: number };

const scan = (root: HTMLElement) => {
  const w = innerWidth;
  const h = innerHeight;
  const cx = w / 2;
  const cy = h * 0.42;
  const reach = Math.max(w, h) * 0.6;
  const top = root.scrollTop;
  const lift = root.scrollHeight - root.clientHeight;
  const busy = [
    ...root.querySelectorAll(".cr-kicker, .cr-title, .cr-sub, .cr-team > *, .cr-foot, .cr-close"),
  ].map((e) => {
    const r = e.getBoundingClientRect();
    return {
      left: r.left,
      right: r.right,
      top: r.top + top - lift,
      bottom: r.bottom + top,
    };
  });
  const free = (x: number, y: number) =>
    x > 16 &&
    x < w - 96 &&
    y > 44 &&
    y < h - 20 &&
    Math.hypot(x - cx, y - cy) < reach &&
    busy.every(
      (r) =>
        x + 80 + GAP < r.left ||
        x - 12 - GAP > r.right ||
        y + 12 + GAP < r.top ||
        y - 34 - GAP > r.bottom,
    );
  const angle = (c: Contact) => ((Math.atan2(c.x - cx, cy - c.y) * 180) / Math.PI + 360) % 360;
  const list: Contact[] = [];
  for (let k = 0; k < 600 && list.length < 7; k++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    if (!free(x, y)) continue;
    if (list.some((c) => Math.hypot(c.x - x, c.y - y) < 110)) continue;
    const dir = Math.random() * Math.PI * 2;
    const v = 5 + Math.random() * 9;
    list.push({
      x,
      y,
      vx: Math.cos(dir) * v,
      vy: Math.sin(dir) * v,
      at: -1e9,
    });
  }
  return { list, free, angle };
};

const paint = (el: HTMLElement | null | undefined, c: Contact) => {
  if (!el) return;
  el.style.left = `${c.x}px`;
  el.style.top = `${c.y}px`;
  el.classList.remove("hit");
  void el.offsetWidth;
  el.classList.add("hit");
};

type Face = { name: string | null; avatar: string | null };

const ICONS = {
  youtube:
    "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z",
  twitch:
    "M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z",
  discord:
    "M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z",
  boosty:
    "M2.661 14.337 6.801 0h6.362L11.88 4.444l-.038.077-3.378 11.733h3.15c-1.321 3.289-2.35 5.867-3.086 7.733-5.816-.063-7.442-4.228-6.02-9.155M8.554 24l7.67-11.035h-3.25l2.83-7.073c4.852.508 7.137 4.33 5.791 8.952C20.16 19.81 14.344 24 8.68 24h-.127z",
};
const LABELS = { youtube: "YouTube", twitch: "Twitch", discord: "Discord", boosty: "Boosty" };

function Card({ p, i, face, lead }: { p: Person; i: number; face?: Face; lead?: boolean }) {
  const src = face?.avatar && `${face.avatar}?size=256`;
  const name = p.name;
  return (
    <div className={lead ? "cr-slot lead" : "cr-slot"} style={{ "--i": i } as CSSProperties}>
      <div className={lead ? "cr-card cr-lead" : "cr-card"}>
        {["tl", "tr", "bl", "br"].map((c) => (
          <span key={c} className={`cr-c ${c}`} />
        ))}
        <div
          className="cr-frame"
          style={p.github ? { cursor: "var(--sp-cursor-link)" } : undefined}
          title={p.github ? `GitHub: ${name}` : undefined}
        >
          <i className="cr-ring" />
          <i className="cr-ring b" />
          {src ? <img src={src} alt="" /> : <b className="cr-ini">{name.slice(0, 2)}</b>}
          {p.github && (
            <a
              href={p.github}
              target="_blank"
              rel="noreferrer"
              aria-label={`GitHub: ${name}`}
              style={{
                position: "absolute",
                inset: 0,
                borderRadius: "50%",
                zIndex: 5,
              }}
            />
          )}
        </div>
        <div className="cr-info">
          <div className="cr-label">{lead ? tr("Командование") : tr("Разработка")}</div>
          <div className="cr-name">{name}</div>
          <div className="cr-role">{tr(p.role)}</div>
          {p.links && (
            <div className="cr-links">
              {p.links.map((l) => (
                <a
                  key={l.kind}
                  className={`cr-${l.kind}`}
                  href={l.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d={ICONS[l.kind]} />
                  </svg>
                  {LABELS[l.kind]}
                </a>
              ))}
            </div>
          )}
          {p.work.length > 0 && (
            <ul className="cr-work">
              {p.work.map((w, k) => (
                <li key={w} style={{ "--k": k } as CSSProperties}>
                  {tr(w)}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Credits({
  onClose,
  onLicense,
}: {
  onClose: () => void;
  onLicense: () => void;
}) {
  const half = Math.ceil(TEAM.length / 2);
  const [faces, setFaces] = useState<Record<string, Face>>({});
  const [out, setOut] = useState(false);
  const [blips, setBlips] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const dots = useRef<(HTMLElement | null)[]>([]);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const spin = el.querySelector(".cr-radar")?.getAnimations()[0];
    const t0 = performance.now();
    const clock = () => (spin ? Number(spin.currentTime) : performance.now() - t0) / 1000;
    let radar: ReturnType<typeof scan> | null = null;
    let prev = -1;
    let raf = 0;
    const place = () => {
      radar = scan(el);
      setBlips(radar.list.length);
    };
    const tick = () => {
      const t = clock();
      const deg = ((t % SWEEP) / SWEEP) * 360;
      if (radar && prev >= 0) {
        radar.list.forEach((c, i) => {
          const a = radar!.angle(c);
          const hit = prev <= deg ? a > prev && a <= deg : a > prev || a <= deg;
          if (!hit || t - c.at < SWEEP / 2) return;
          if (c.at > 0) {
            const x = c.x + c.vx;
            const y = c.y + c.vy;
            if (radar!.free(x, y)) Object.assign(c, { x, y });
            else Object.assign(c, { vx: -c.vx, vy: -c.vy });
          }
          c.at = t;
          paint(dots.current[i], c);
        });
      }
      prev = deg;
      raf = requestAnimationFrame(tick);
    };
    let live = true;
    const settle = el
      .getAnimations({ subtree: true })
      .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
      .map((a) => a.finished);
    void Promise.allSettled(settle).then(() => live && place());
    raf = requestAnimationFrame(tick);
    window.addEventListener("resize", place);
    return () => {
      live = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", place);
    };
  }, []);

  useEffect(() => {
    fetch("/api/credits")
      .then((r) => (r.ok ? r.json() : {}))
      .then(setFaces, () => undefined);
  }, []);

  const close = () => {
    setOut(true);
    setTimeout(onClose, 260);
  };
  const shut = useRef(close);
  shut.current = close;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && shut.current();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return createPortal(
    <div
      ref={root}
      className={out ? "credits out" : "credits"}
      role="dialog"
      aria-modal="true"
      onMouseDown={close}
    >
      <div className="cr-bg">
        <svg className="cr-relief" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice">
          <defs>
            <filter id="cr-warp">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.004 0.006"
                numOctaves="3"
                seed="7"
              />
              <feDisplacementMap in="SourceGraphic" scale="120" />
            </filter>
          </defs>
          <g filter="url(#cr-warp)" fill="none" stroke="#5c584f" strokeWidth="1" opacity="0.2">
            <ellipse cx="600" cy="400" rx="120" ry="90" />
            <ellipse cx="600" cy="400" rx="220" ry="165" />
            <ellipse cx="600" cy="400" rx="330" ry="250" />
            <ellipse cx="600" cy="400" rx="450" ry="340" />
            <ellipse cx="600" cy="400" rx="580" ry="440" />
            <ellipse cx="600" cy="400" rx="720" ry="560" />
          </g>
        </svg>
        <div className="cr-stencil" aria-hidden="true">
          ПЕХ ЭЛИТА
        </div>
        <div className="cr-mapgrid" />
        <div className="cr-rings" />
        <div className="cr-radar" />
        <div className="cr-compass" aria-hidden="true">
          <b className="n">N</b>
          <b className="e">E</b>
          <b className="s">S</b>
          <b className="w">W</b>
        </div>
        <div className="cr-blips">
          {Array.from({ length: blips }, (_, i) => (
            <i
              key={i}
              ref={(e) => {
                dots.current[i] = e;
              }}
            >
              <b>[{tr("ЧСВ")}]</b>
            </i>
          ))}
        </div>
      </div>

      <div className="cr-furniture" aria-hidden="true">
        <i className="cr-corner tl" />
        <i className="cr-corner tr" />
        <i className="cr-corner bl" />
        <i className="cr-corner br" />
        <div className="cr-coord top">
          <span>K09</span>
          <span>K10</span>
          <span>K11</span>
          <span>K12</span>
          <span>K13</span>
          <span>K14</span>
        </div>
        <div className="cr-coord left">
          <span>3</span>
          <span>5</span>
          <span>7</span>
          <span>9</span>
          <span>11</span>
        </div>
        <div className="cr-scale">
          <div className="cr-scale-bar">
            <i />
            <i />
            <i />
            <i />
          </div>
          <div className="cr-scale-num">
            <span>0</span>
            <span>1</span>
            <span>2 KM</span>
          </div>
        </div>
        <div className="cr-stamp">
          ПЕХ ЭЛИТА<small>{tr("Сов. секретно")}</small>
        </div>
      </div>

      <button className="cr-close" aria-label={tr("Закрыть")} onClick={close}>
        ✕
      </button>
      <div className="cr-body" onMouseDown={(e) => e.stopPropagation()}>
        <div className="cr-kicker">Squad Planner</div>
        <h1 className="cr-title">
          <span className="cr-tag">PE</span> {tr("Пех Элита")}
        </h1>
        <div className="cr-sub">{tr("Кто это сделал")}</div>
        <div className="cr-team">
          {TEAM.slice(0, half).map((p, i) => (
            <Card key={p.name} p={p} i={i + 1} face={p.id ? faces[p.id] : undefined} />
          ))}
          <Card p={LEADER} i={0} face={faces[LEADER.id]} lead />
          {TEAM.slice(half).map((p, i) => (
            <Card key={p.name} p={p} i={half + i + 1} face={p.id ? faces[p.id] : undefined} />
          ))}
        </div>
        <div className="cr-foot">
          [PE] 2026 · {tr("все права защищены")} ·{" "}
          <button onClick={onLicense}>{tr("Лицензия")}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
