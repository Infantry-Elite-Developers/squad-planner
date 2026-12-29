import { useEffect, useMemo, useState } from "react";
import { icon } from "leaflet";
import { Marker } from "react-leaflet";
import { tr } from "../i18n";
import { toLatLng } from "../map/coords";
import { routePosition, type Route } from "../map/navigation";
import { fmtTime } from "../speeds";
import { PauseIcon, PlayIcon } from "./Icons";

type Track = { id: string; route: Route; url: string };

export default function RoutePlayer({ tracks }: { tracks: Track[] }) {
  const [elapsed, setElapsed] = useState(0);
  const [active, setActive] = useState(false);
  const [rate, setRate] = useState(1);
  const duration = Math.max(0, ...tracks.map(({ route }) => route.seconds));
  const playing = active && elapsed < duration;
  const markers = useMemo(
    () =>
      tracks.map(({ url }) =>
        icon({
          iconUrl: url,
          iconSize: [32, 32],
          iconAnchor: [16, 16],
          className: "navigator-moving",
        }),
      ),
    [tracks],
  );

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(tick);
    function tick(now: number) {
      const delta = (Math.max(0, now - last) * rate) / 1000;
      last = now;
      setElapsed((value) => Math.min(duration, value + delta));
      frame = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(frame);
  }, [playing, duration, rate]);

  if (!duration) return null;
  const label = tr(playing ? "Пауза" : "Проиграть маршруты");
  return (
    <div className="navigator-player">
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={() => {
          if (elapsed >= duration) setElapsed(0);
          setActive(!playing);
        }}
      >
        {playing ? <PauseIcon /> : <PlayIcon />}
      </button>
      <input
        type="range"
        min={0}
        max={duration}
        step="any"
        value={elapsed}
        aria-label={tr("Время маршрута")}
        aria-valuetext={fmtTime(elapsed)}
        onChange={(event) => {
          setActive(playing);
          setElapsed(event.currentTarget.valueAsNumber);
        }}
      />
      <span>
        {fmtTime(elapsed)} / {fmtTime(duration)}
      </span>
      <select
        aria-label={tr("Скорость")}
        value={rate}
        onChange={(e) => setRate(Number(e.target.value))}
      >
        {[1, 2, 4, 8, 16].map((speed) => (
          <option key={speed} value={speed}>
            {speed}×
          </option>
        ))}
      </select>
      {(playing || elapsed > 0) &&
        tracks.map(({ id, route }, index) => {
          const point = routePosition(route, elapsed);
          return (
            <Marker
              key={id}
              position={toLatLng(point.x, point.y)}
              icon={markers[index]}
              interactive={false}
              keyboard={false}
              zIndexOffset={1100}
            />
          );
        })}
    </div>
  );
}
