import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type WheelEvent,
} from "react";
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
const ROTATE_STEP = 15;

export default function App() {
  const [mapId, setMapId] = useState(MAPS[0].id);
  const [tool, setTool] = useState<ToolId>("pan");
  const [side, setSide] = useState<Side>("blue");
  const [selected, setSelected] = useState<string | null>(null);
  const [plans, setPlans] = useState<Record<string, Placed[]>>({});
  const [showGrid, setShowGrid] = useState(true);
  const [cursor, setCursor] = useState<Point | null>(null);
  const hovered = useRef<string | null>(null);
  const map = MAPS.find((m) => m.id === mapId)!;
  const objects = plans[mapId] ?? EMPTY;

  const edit = useCallback(
    (fn: (list: Placed[]) => Placed[]) =>
      setPlans((p) => ({ ...p, [mapId]: fn(p[mapId] ?? EMPTY) })),
    [mapId],
  );
  const add = useCallback(
    (type: string, p: Point) => {
      const id = crypto.randomUUID();
      edit((list) => [...list, { id, type, side, angle: 0, ...p }]);
    },
    [side, edit],
  );
  const place = useCallback(
    (p: Point) => {
      if (tool === "place" && selected) add(selected, p);
    },
    [tool, selected, add],
  );
  const update = useCallback(
    (id: string, fn: (o: Placed) => Partial<Placed>) =>
      edit((list) => list.map((o) => (o.id === id ? { ...o, ...fn(o) } : o))),
    [edit],
  );
  const move = useCallback(
    (id: string, p: Point) =>
      update(id, () => ({
        x: Math.min(Math.max(p.x, 0), map.width - 1),
        y: Math.min(Math.max(p.y, 0), map.height - 1),
      })),
    [update, map.width, map.height],
  );
  const rotate = useCallback(
    (id: string, deg: number) =>
      update(id, (o) => ({ angle: (o.angle + deg + 360) % 360 })),
    [update],
  );
  const setAngle = useCallback(
    (id: string, angle: number) => update(id, () => ({ angle })),
    [update],
  );
  const remove = useCallback(
    (id: string) => edit((list) => list.filter((o) => o.id !== id)),
    [edit],
  );
  const hover = useCallback((id: string | null) => {
    hovered.current = id;
  }, []);
  const clear = () => {
    if (confirm("Удалить все объекты с этой карты?")) edit(() => EMPTY);
  };

  const pick = (type: string) => {
    const same = tool === "place" && type === selected;
    setSelected(same ? null : type);
    setTool(same ? "pan" : "place");
  };

  const onWheel = (e: WheelEvent) => {
    const onMarker = (e.target as Element).closest(".obj-marker");
    if (!e.shiftKey || !onMarker || !hovered.current) return;
    e.stopPropagation();
    rotate(hovered.current, Math.sign(e.deltaY || e.deltaX) * ROTATE_STEP);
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
        <div
          className={tool === "pan" ? "stage" : "stage drawing"}
          onWheelCapture={onWheel}
        >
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
            onRotate={setAngle}
            onRemove={remove}
            onHover={hover}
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
        <span className="spacer" />
        <span className="muted">
          ЛКМ: двигать, ПКМ: удалить, Shift+ЛКМ: повернуть
        </span>
      </footer>
    </div>
  );
}
