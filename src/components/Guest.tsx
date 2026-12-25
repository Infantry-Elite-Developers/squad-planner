import { useEffect, useRef, useState } from "react";
import "./Guest.css";
import { useDismiss } from "../dismiss";
import { tr } from "../i18n";
import { CollabIcon } from "./Icons";
import peek from "../assets/chinchilla/peek.webp";
import thief from "../assets/chinchilla/thief.webp";

const CHANNEL = "https://www.youtube.com/@chinchillasquad";

const Tube = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 5h16q3 0 3 3v8q0 3-3 3H4q-3 0-3-3V8q0-3 3-3z" fill="currentColor" />
    <path className="gc-play" d="M10 8.500v7l6-3.500z" />
  </svg>
);

const Chat = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="currentColor"
      d="M20.300 4.400A19.800 19.800 0 0 0 15.400 2.900l-.6 1.300a18.300 18.300 0 0 0-5.500 0L8.600 2.900a19.700 19.700 0 0 0-4.900 1.500C.5 9 -.3 13.600.1 18.100a19.900 19.900 0 0 0 6 3l1.300-2a13 13 0 0 1-1.900-.9l.4-.3a14.200 14.200 0 0 0 12.200 0l.4.3c-.6.400-1.200.7-1.900.9l1.300 2a19.800 19.800 0 0 0 6-3c.5-5.200-.8-9.700-3.600-13.700zM8 15.300c-1.200 0-2.200-1.100-2.200-2.400S6.800 10.500 8 10.500s2.200 1.100 2.200 2.400-1 2.400-2.200 2.400zm8 0c-1.200 0-2.200-1.100-2.200-2.400s1-2.400 2.200-2.400 2.200 1.100 2.200 2.400-1 2.400-2.200 2.400z"
    />
  </svg>
);

const SIT = 20000;
const DUCK = 1500;

export default function Guest({ head = false }: { head?: boolean }) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useDismiss(box, open, setOpen);
  const seen = up || open;
  useEffect(() => {
    if (open) return;
    const timer = setTimeout(() => setUp(!up), up ? SIT : DUCK);
    return () => clearTimeout(timer);
  }, [up, open]);
  return (
    <div className={head ? "guest guest-dock" : "guest"} ref={box}>
      {!head && <CollabIcon />}
      <button
        className={seen ? "guest-btn up" : "guest-btn"}
        aria-label="Chin Chilla Squad"
        aria-expanded={open}
        title={tr("Кто такой Chin Chilla Squad")}
        onClick={() => setOpen(!open)}
      >
        <img src={peek} alt="" />
        {!head && <span>Chin Chilla Squad</span>}
      </button>
      {open && (
        <div className="guest-card" role="dialog" aria-label="Chin Chilla Squad">
          <div className="gc-top">
            <i className="gc-face" style={{ backgroundImage: `url(${thief})` }} />
            <b>Chin Chilla Squad</b>
          </div>
          <p>{tr("Гайды, обучалки, хитрости и расследования по Squad")}</p>
          <a className="gc-main" href={CHANNEL} target="_blank" rel="noreferrer">
            <Tube />
            {tr("Смотреть на YouTube")}
          </a>
          <a href="https://discord.gg/K22T7qDTcY" target="_blank" rel="noreferrer">
            <Chat />
            {tr("Сервер в Discord")}
          </a>
          <a href="https://www.youtube.com/@ChinChillaVIP" target="_blank" rel="noreferrer">
            <Tube />
            {tr("Второй канал, Chin Chilla VIP")}
          </a>
        </div>
      )}
    </div>
  );
}
