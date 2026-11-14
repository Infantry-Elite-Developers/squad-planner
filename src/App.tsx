import { useCallback, useEffect, useState } from "react";
import GameMap from "./components/GameMap";
import Palette from "./components/Palette";
import Sidebar from "./components/Sidebar";
import Toolbar from "./components/Toolbar";
import type { Point } from "./map/coords";
import { gridRef } from "./map/grid";
import { MAPS } from "./map/maps";
import { objectInfo, sideInfo, type Placed, type Side } from "./objects";
import { TOOLS, type ToolId } from "./tools";

const EMPTY: Placed[] = [];

export default function App() {
  const [mapId, setMapId] = useState(MAPS[0].id);
  const [tool, setTool] = useState<ToolId>("pan");
  const [side, setSide] = useState<Side>("blue");
  const [selected, setSelected] = useState<string | null>(null);
  const [plans, setPlans] = useState<Record<string, Placed[]>>({});
  const [showGrid, setShowGrid] = useState(true);
  const [cursor, setCursor] = useState<Point | null>(null);
  const map = MAPS.find((m) => m.id === mapId)!;
  const objects = plans[mapId] ?? EMPTY;

  const edit = useCallback(
    (fn: (list: Placed[]) => Placed[]) =>
      setPlans((p) => ({ ...p, [mapId]: fn(p[mapId] ?? EMPTY) })),
    [mapId],
  );
  const place = useCallback(
    (p: Point) => {
      if (tool !== "place" || !selected) return;
      const id = crypto.randomUUID();
      edit((list) => [...list, { id, type: selected, side, ...p }]);
    },
    [tool, selected, side, edit],
  );
  const move = useCallback(
    (id: string, p: Point) =>
      edit((list) => list.map((o) => (o.id === id ? { ...o, ...p } : o))),
    [edit],
  );
  const remove = useCallback(
    (id: string) => edit((list) => list.filter((o) => o.id !== id)),
    [edit],
  );
  const clear = () => {
    if (confirm("Удалить все объекты с этой карты?")) edit(() => EMPTY);
  };

  const pick = (type: string) => {
    const same = tool === "place" && type === selected;
    setSelected(same ? null : type);
    setTool(same ? "pan" : "place");
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTool("pan");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const status =
    tool === "place" && selected
      ? `Вставка: ${objectInfo(selected).name} (${sideInfo(side).name})`
      : TOOLS.find((t) => t.id === tool)?.name;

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
        <button disabled={!objects.length} onClick={clear}>
          Очистить
        </button>
        <button disabled>Сохранить</button>
      </header>
      <div className="main">
        <aside className="panel leftbar">
          <Toolbar tool={tool} onChange={setTool} />
          <Palette
            side={side}
            selected={tool === "place" ? selected : null}
            onSide={setSide}
            onSelect={pick}
          />
        </aside>
        <div className={tool === "pan" ? "stage" : "stage drawing"}>
          <GameMap
            key={map.id}
            image_url={map.image}
            width={map.width}
            height={map.height}
            showGrid={showGrid}
            objects={objects}
            tool={tool}
            onCursor={setCursor}
            onClick={place}
            onMove={move}
            onRemove={remove}
          />
        </div>
        <Sidebar
          map={map}
          objects={objects}
          showGrid={showGrid}
          onShowGrid={setShowGrid}
          onRemove={remove}
        />
      </div>
      <footer className="statusbar">
        <span className="coord">
          {cursor ? gridRef(cursor.x, cursor.y) : "-"}
        </span>
        <span className="muted">{status}</span>
      </footer>
    </div>
  );
}
