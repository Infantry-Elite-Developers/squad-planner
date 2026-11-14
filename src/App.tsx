import { useState } from "react";
import GameMap from "./components/GameMap";
import CurPoints from "./components/CurPoints";
import { MAPS, mapsInfo } from "./map/maps";

const firstLayer = (id: string) => mapsInfo[id]?.layers[0]?.id ?? "";

export default function App() {
  const [mapId, setMapId] = useState(MAPS[0].id);
  const [layerId, setLayerId] = useState(firstLayer(MAPS[0].id));
  const [picked, setPicked] = useState<number[]>([]);
  const [us, setUs] = useState<0 | 1 | null>(null);
  const map = MAPS.find((m) => m.id === mapId)!;
  const data = mapsInfo[mapId];
  const layers = data?.layers ?? [];
  const layer = layers.find((l) => l.id === layerId);
  const chMap = (id: string) => {
    setMapId(id);
    setLayerId(firstLayer(id));
    setPicked([]);
    setUs(null);
  };
  const chLayer = (id: string) => {
    setLayerId(id);
    setPicked([]);
  };
  const toggle = (i: number) =>
    setPicked((prev) =>
      prev.includes(i) ? prev.filter((p) => p !== i) : [...prev, i],
    );

  return (
    <div className="app">
      <div className="topbar">
        Squad Planner{" "}
        <select value={mapId} onChange={(e) => chMap(e.target.value)}>
          {MAPS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>{" "}
        <select
          value={layerId}
          onChange={(e) => chLayer(e.target.value)}
          disabled={!layers.length}
        >
          {!layers.length && <option value="">no data</option>}
          {layers.map((l) => (
            <option key={l.id} value={l.id}>
              {l.id}
            </option>
          ))}
        </select>{" "}
        {(picked.length > 0 || us !== null) && (
          <button
            onClick={() => {
              setPicked([]);
              setUs(null);
            }}
          >
            Reset
          </button>
        )}
      </div>
      <div className="stage">
        <GameMap
          key={map.id}
          imageUrl={map.image}
          width={map.width}
          height={map.height}
        >
          {data && layer && (
            <CurPoints
              points={data.points}
              layer={layer}
              picked={picked}
              us={us}
              onToggle={toggle}
              onUs={setUs}
            />
          )}
        </GameMap>
      </div>
    </div>
  );
}
