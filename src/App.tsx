import GameMap from "./components/GameMap";
import { useState } from "react";
import { MAPS } from "./map/maps";

export default function App() {
  const [mapId, setMapId] = useState(MAPS[0].id);
  const map = MAPS.find((m) => m.id == mapId)!;
  return (
    <div className="app">
      <div className="topbar">Squad Planner </div>
      <select value={mapId} onChange={(e) => setMapId(e.target.value)}>
        {MAPS.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>
      <div className="stage">
        <GameMap
          key={map.id}
          image_url={map.image}
          width={map.width}
          height={map.height}
        />
      </div>
    </div>
  );
}
