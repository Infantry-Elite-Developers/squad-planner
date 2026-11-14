import { useState } from "react";
import GameMap from "./components/GameMap";
import Sidebar from "./components/Sidebar";
import Toolbar from "./components/Toolbar";
import type { Point } from "./map/coords";
import { gridRef } from "./map/grid";
import { MAPS } from "./map/maps";
import { TOOLS, type ToolId } from "./tools";

export default function App() {
  const [mapId, setMapId] = useState(MAPS[0].id);
  const [tool, setTool] = useState<ToolId>("pan");
  const [showGrid, setShowGrid] = useState(true);
  const [cursor, setCursor] = useState<Point | null>(null);
  const map = MAPS.find((m) => m.id === mapId)!;
  const toolName = TOOLS.find((t) => t.id === tool)!.name;

  return (
    <div className="app">
      <header className="topbar">
        <span className="logo">
          Squad Planner <b>[PE]</b>
        </span>
        <select value={mapId} onChange={(e) => setMapId(e.target.value)}>
          {MAPS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <div className="spacer" />
        <button disabled>Очистить</button>
        <button disabled>Сохранить</button>
      </header>
      <div className="main">
        <Toolbar tool={tool} onChange={setTool} />
        <div className={tool === "pan" ? "stage" : "stage drawing"}>
          <GameMap
            key={map.id}
            image_url={map.image}
            width={map.width}
            height={map.height}
            showGrid={showGrid}
            onCursor={setCursor}
          />
        </div>
        <Sidebar map={map} showGrid={showGrid} onShowGrid={setShowGrid} />
      </div>
      <footer className="statusbar">
        <span className="coord">{cursor ? gridRef(cursor.x, cursor.y) : "-"}</span>
        <span className="muted">{toolName}</span>
      </footer>
    </div>
  );
}
