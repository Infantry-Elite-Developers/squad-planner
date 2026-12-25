import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import "./Doodles.css";
import DoodleArt from "./DoodleArt";
import dance from "../assets/chinchilla/dance.webp";

const NEXT = 10000;
const LIFE = 19800;
const DRAW = 8000;
const RUB = 2600;
const THROW = 950;
const PLACES = [17, 42, 38, 30];
const TILTS = [-3, 2, 3, -2, 1];
const KEY = "sqp:doodle";

const saved = () => {
  try {
    return Number(localStorage.getItem(KEY)) || 0;
  } catch {
    return 0;
  }
};
const save = (n: number) => {
  try {
    localStorage.setItem(KEY, String(n));
  } catch {
    return;
  }
};

function draw(box: HTMLElement) {
  const lines = [...box.querySelectorAll<SVGPathElement>(".ink path")].map((path) => {
    const length = path.getTotalLength();
    return { path, length, time: 115 + length * Math.abs(path.getScreenCTM()?.a ?? 1) * 2.6 };
  });
  const pace = Math.min(1, DRAW / lines.reduce((sum, line) => sum + line.time, 0));
  let at = 150;
  for (const { path, length, time } of lines) {
    path.style.strokeDasharray = `${length} ${length * 2 + 20}`;
    path.animate([{ strokeDashoffset: length * 1.05 + 4 }, { strokeDashoffset: 0 }], {
      delay: at,
      duration: time * pace * 0.8,
      fill: "both",
      easing: "ease-in-out",
    });
    at += time * pace;
  }
}

function erase(box: HTMLElement) {
  const ink = box.querySelector<SVGGElement>(".ink");
  const rub = box.querySelector<SVGPathElement>(".rub");
  const eraser = box.querySelector<SVGGElement>(".eraser");
  if (!ink || !rub || !eraser) return;
  const length = rub.getTotalLength();
  const turns = (rub.getAttribute("d") ?? "").slice(1).split("L");
  rub.style.strokeDasharray = `${length} ${length * 2}`;
  rub.animate([{ strokeDashoffset: length }, { strokeDashoffset: 0 }], {
    duration: RUB,
    fill: "both",
  });
  ink.setAttribute("mask", ink.dataset.mask ?? "");
  const points = turns.map((turn) => turn.split(" ").map(Number));
  eraser.animate(
    points.map(([x, y]) => ({ transform: `translate(${x}px, ${y}px)` })),
    { duration: RUB },
  );
  const [x, y] = points[points.length - 1];
  const floor = box.parentElement?.getBoundingClientRect().bottom ?? innerHeight;
  const drop =
    (floor - box.getBoundingClientRect().top) / Math.abs(ink.getScreenCTM()?.a ?? 1) - y + 60;
  const kick = 140 + Math.sqrt(19600 + 280 * drop);
  eraser.animate(
    Array.from({ length: 25 }, (_, i) => {
      const t = i / 24;
      const fall = (drop + kick) * t * t - kick * t;
      return {
        transform: `translate(${x - 130 * t}px, ${y + fall}px) rotate(${-600 * t}deg)`,
      };
    }),
    { delay: RUB, duration: THROW, fill: "forwards" },
  );
  eraser.animate([{ opacity: 0 }, { opacity: 1, offset: 0.04 }, { opacity: 1 }], {
    duration: RUB + THROW,
  });
}

function Doodle({
  n,
  turn,
  gone,
  still,
}: {
  n: number;
  turn: number;
  gone: () => void;
  still: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [leave, setLeave] = useState(false);
  useLayoutEffect(() => {
    if (!still && box.current) draw(box.current);
  }, [still]);
  useEffect(() => {
    if (still) return;
    const timers = [
      setTimeout(() => box.current && erase(box.current), LIFE - THROW - RUB),
      setTimeout(() => setLeave(true), LIFE - THROW),
      setTimeout(gone, LIFE),
    ];
    return () => timers.forEach(clearTimeout);
  }, [still, gone]);
  return (
    <div
      ref={box}
      className={`doodle ${turn % 2 ? "right" : "left"}${leave ? " leave" : ""}`}
      style={
        {
          top: `${PLACES[turn % PLACES.length]}%`,
          "--tilt": `${TILTS[turn % TILTS.length]}deg`,
        } as CSSProperties
      }
    >
      <DoodleArt n={n} />
    </div>
  );
}

export default function Doodles() {
  const [still] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [start] = useState(saved);
  const [span, setSpan] = useState({ from: 0, to: still ? 2 : 1 });
  const [gone] = useState(() => () => setSpan((s) => ({ ...s, from: s.from + 1 })));
  useEffect(() => save(start + span.to), [start, span.to]);
  useEffect(() => {
    if (still) return;
    const timer = setInterval(() => {
      if (!document.hidden) setSpan((s) => ({ ...s, to: s.to + 1 }));
    }, NEXT);
    return () => clearInterval(timer);
  }, [still]);
  return (
    <div className="doodles" aria-hidden="true">
      {!still && <img className="dancer" src={dance} alt="" fetchPriority="low" />}
      {Array.from({ length: Math.max(0, span.to - span.from) }, (_, i) => span.from + i).map(
        (turn) => (
          <Doodle key={turn} n={start + turn} turn={turn} gone={gone} still={still} />
        ),
      )}
    </div>
  );
}
