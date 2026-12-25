import { tr } from "../i18n";
import { useEffect, useMemo } from "react";
import { endAt, lineMoves, type Drawing } from "../drawings";
import { fmtTime } from "../speeds";
import { pause, play, seek, setMax, setMount, setRate, stop, useSim } from "../sim";
import { PauseIcon, PlayIcon, StopIcon } from "./Icons";

const RATES = [1, 5, 10];

export default function SimBar({ drawings: all }: { drawings: Drawing[] }) {
  const drawings = all.filter((d) => d.kind !== "strike" && lineMoves(d).length > 0);
  const { t, playing, rate, mount, mapK } = useSim();
  const max = useMemo(
    () => drawings.reduce((m, d) => Math.max(m, endAt(d, mount, mapK)), 0),
    [drawings, mount, mapK],
  );
  const none = !drawings.length;
  useEffect(() => {
    if (none) stop();
    else setMax(max);
  }, [none, max]);
  if (none) return null;
  const cur = Math.min(t ?? 0, max);
  return (
    <div className="sim-bar">
      <button
        className="sim-play"
        title={playing ? tr("Пауза") : tr("Старт")}
        aria-label={playing ? tr("Пауза") : tr("Старт")}
        onClick={() => (playing ? pause() : play(max))}
      >
        {playing ? <PauseIcon /> : <PlayIcon />}
      </button>
      <button title={tr("Сброс")} aria-label={tr("Сброс")} disabled={t === null} onClick={stop}>
        <StopIcon />
      </button>
      <input
        type="range"
        min={0}
        max={Math.ceil(max)}
        step={1}
        value={cur}
        onChange={(e) => {
          pause();
          seek(+e.target.value, max);
        }}
      />
      <span className="sim-time">
        {fmtTime(cur)} / {fmtTime(max)}
      </span>
      <button
        className="sim-rate"
        title={tr("Скорость")}
        onClick={() => setRate(RATES[(RATES.indexOf(rate) + 1) % RATES.length])}
      >
        ×{rate}
      </button>
      {RATES.map((r) => (
        <button key={r} className={r === rate ? "sim-r on" : "sim-r"} onClick={() => setRate(r)}>
          ×{r}
        </button>
      ))}
      <button
        className={mount ? "on" : ""}
        title={tr("Учитывать время посадки и завода техники")}
        onClick={() => setMount(!mount)}
      >
        {tr("Посадка")}
      </button>
    </div>
  );
}
