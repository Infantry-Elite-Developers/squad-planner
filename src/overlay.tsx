import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { MAPS, mapsInfo } from "./map/maps";
import { click, solve } from "./map/solver";
import type { Layer } from "./data/types";
import "./overlay.css";

type OverlayBridge = {
  hide: () => void;
  toggleClickThrough: () => void;
  openExternal: (url: string) => void;
};

declare global {
  interface Window {
    overlay?: OverlayBridge;
  }
}

const SITE = "https://elite.myftp.org";
const firstMap = MAPS[0].id;

function layerName(layer: Layer) {
  return layer.id.replaceAll("_", " ");
}

function Overlay() {
  const [mapId, setMapId] = useState(firstMap);
  const [layerId, setLayerId] = useState(mapsInfo[firstMap].layers[0].id);
  const [picked, setPicked] = useState<number[]>([]);
  const [side, setSide] = useState<0 | 1>(0);
  const map = MAPS.find((item) => item.id === mapId) ?? MAPS[0];
  const data = mapsInfo[mapId];
  const layers = data?.layers ?? [];
  const layer = layers.find((item) => item.id === layerId) ?? layers[0];
  const result = useMemo(
    () => (layer ? solve(layer, picked, side) : null),
    [layer, picked, side],
  );
  const available = result
    ? new Set(
        [...result.steps]
          .filter(([id, steps]) => !result.pinned.has(id) && steps.has(result.next))
          .map(([id]) => id),
      )
    : new Set<number>();

  const changeMap = (id: string) => {
    const next = mapsInfo[id]?.layers[0]?.id ?? "";
    setMapId(id);
    setLayerId(next);
    setPicked([]);
  };

  const changeLayer = (id: string) => {
    setLayerId(id);
    setPicked([]);
  };

  const choosePoint = (id: number) => {
    if (!layer) return;
    setPicked((current) => click(layer, current, side, id));
  };

  const openLayer = () => {
    const query = new URLSearchParams({ map: mapId, layer: layerId });
    window.overlay?.openExternal(`${SITE}/?${query}`);
  };

  return (
    <main className="overlay-shell">
      <header className="overlay-titlebar">
        <strong>Squad Planner</strong>
        <span>RAAS overlay</span>
        <div className="overlay-actions">
          <button type="button" onClick={() => window.overlay?.toggleClickThrough()} title="Toggle click-through">◌</button>
          <button type="button" onClick={() => window.overlay?.hide()} title="Hide overlay">×</button>
        </div>
      </header>
      <section className="overlay-controls">
        <label>
          Map
          <select value={mapId} onChange={(event) => changeMap(event.target.value)}>
            {MAPS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label>
          Layer
          <select value={layerId} onChange={(event) => changeLayer(event.target.value)}>
            {layers.map((item) => <option key={item.id} value={item.id}>{layerName(item)}</option>)}
          </select>
        </label>
        <label>
          Direction
          <select value={side} onChange={(event) => { setSide(Number(event.target.value) as 0 | 1); setPicked([]); }}>
            <option value="0">Main →</option>
            <option value="1">← Main</option>
          </select>
        </label>
      </section>
      <section className="overlay-status">
        <span>{layer?.mode ?? ""}</span>
        <span>Next point {result?.next ?? 1}</span>
        <span>{picked.length} selected</span>
      </section>
      <section className="overlay-map" style={{ backgroundImage: `url(${SITE}${map.image})` }}>
        {data.points.map((point, id) => {
          const step = result?.pinned.get(id) ?? result?.steps.get(id)?.values().next().value;
          const selected = picked.includes(id);
          const next = available.has(id);
          return (
            <button
              key={point.name}
              type="button"
              className={`overlay-point${selected ? " selected" : ""}${next ? " next" : ""}`}
              style={{ left: `${(point.x / map.width) * 100}%`, top: `${(point.y / map.height) * 100}%` }}
              onClick={() => choosePoint(id)}
              title={point.name}
            >
              <span>{step ?? ""}</span>
            </button>
          );
        })}
      </section>
      <footer className="overlay-footer">
        <button type="button" onClick={() => setPicked([])}>Reset</button>
        <button type="button" className="primary" onClick={openLayer}>Open layer on site</button>
        <small>Ctrl+Shift+O show/hide</small>
      </footer>
    </main>
  );
}

createRoot(document.getElementById("overlay-root")!).render(<Overlay />);
