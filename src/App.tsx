import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type WheelEvent,
} from "react";
import ConfirmDialog from "./components/ConfirmDialog";
import Dropdown from "./components/Dropdown";
import type { Drawing } from "./drawings";
import type { MoveClass } from "./speeds";
import GameMap from "./components/GameMap";
import Palette from "./components/Palette";
import Sidebar from "./components/Sidebar";
import Toolbar from "./components/Toolbar";
import type { Point } from "./map/coords";
import { gridRef } from "./map/grid";
import CurPoints from "./components/CurPoints";
import { MAPS, mapsInfo } from "./map/maps";
import { objectInfo, sideInfo, type Placed, type Side } from "./objects";
import { TOOLS, type ToolId } from "./tools";

const EMPTY: Placed[] = [];
const NO_LINES: Drawing[] = [];
const HINTS: Record<ToolId, string> = {
  pan: "ЛКМ: двигать, ПКМ: удалить, Shift+ЛКМ: повернуть",
  place: "ЛКМ: поставить, Esc: выйти",
  arrow: "Клик: начало, клик: конец. ПКМ: отмена",
  route: "Клики: точки. Двойной клик, Enter или ПКМ: закончить. Backspace: убрать точку",
  eraser: "Клик по объекту или линии: удалить",
};
const ROTATE_STEP = 15;
const MAP_OPTIONS = MAPS.map((m) => ({ value: m.id, label: m.name }));
const firstLayer = (id: string) => mapsInfo[id]?.layers[0]?.id ?? "";

export default function App() {
  const [mapId, setMapId] = useState(MAPS[0].id);
  const [tool, setTool] = useState<ToolId>("pan");
  const [side, setSide] = useState<Side>("blue");
  const [mv, setMv] = useState<MoveClass>("logi");
  const [selected, setSelected] = useState<string | null>(null);
  const [plans, setPlans] = useState<Record<string, Placed[]>>({});
  const [lines, setLines] = useState<Record<string, Drawing[]>>({});
  const [showGrid, setShowGrid] = useState(true);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [layerId, setLayerId] = useState(firstLayer(MAPS[0].id));
  const [picked, setPicked] = useState<number[]>([]);
  const [us, setUs] = useState<0 | 1>(0);
  const [showPts, setShowPts] = useState(true);
  const hovered = useRef<string | null>(null);
  const map = MAPS.find((m) => m.id === mapId)!;
  const objects = plans[mapId] ?? EMPTY;
  const draws = lines[mapId] ?? NO_LINES;
  const data = mapsInfo[mapId];
  const layers = data?.layers ?? [];
  const layer = layers.find((l) => l.id === layerId);
  const layerOpts = layers.map((l) => ({ value: l.id, label: l.id }));

  const chMap = (id: string) => {
    setMapId(id);
    setLayerId(firstLayer(id));
    setPicked([]);
    setUs(0);
  };
  const chLayer = (id: string) => {
    setLayerId(id);
    setPicked([]);
  };
  const resetPts = () => {
    setPicked([]);
    setUs(0);
  };
  const toggle = useCallback(
    (i: number) =>
      setPicked((prev) =>
        prev.includes(i) ? prev.filter((p) => p !== i) : [...prev, i],
      ),
    [],
  );
  const ptsLayer = useMemo(
    () =>
      showPts && data && layer ? (
        <CurPoints
          points={data.points}
          layer={layer}
          picked={picked}
          us={us}
          onToggle={toggle}
          onUs={setUs}
        />
      ) : null,
    [showPts, data, layer, picked, us, toggle],
  );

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
  const addLine = useCallback(
    (d: Drawing) =>
      setLines((p) => ({ ...p, [mapId]: [...(p[mapId] ?? []), d] })),
    [mapId],
  );
  const removeLine = useCallback(
    (id: string) =>
      setLines((p) => ({
        ...p,
        [mapId]: (p[mapId] ?? []).filter((d) => d.id !== id),
      })),
    [mapId],
  );
  const hover = useCallback((id: string | null) => {
    hovered.current = id;
  }, []);
  const closeConfirm = useCallback(() => setConfirming(false), []);
  const clear = () => {
    edit(() => EMPTY);
    setLines((p) => ({ ...p, [mapId]: [] }));
    setConfirming(false);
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
    const onContextMenu = (e: MouseEvent) => {
      if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("contextmenu", onContextMenu);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("contextmenu", onContextMenu);
    };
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
        <Dropdown value={mapId} options={MAP_OPTIONS} onChange={chMap} />
        <div className="spacer" />
        <button
          disabled={!objects.length && !draws.length}
          onClick={() => setConfirming(true)}
        >
          Очистить карту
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
            imageUrl={map.image}
            width={map.width}
            height={map.height}
            showGrid={showGrid}
            objects={objects}
            drawings={draws}
            side={side}
            mv={mv}
            tool={tool}
            onCursor={setCursor}
            onClick={place}
            onMove={move}
            onRotate={setAngle}
            onRemove={remove}
            onHover={hover}
            onDraw={addLine}
            onRemoveDrawing={removeLine}
          >
            {ptsLayer}
          </GameMap>
        </div>
        <Sidebar
          map={map}
          objects={objects}
          showGrid={showGrid}
          onShowGrid={setShowGrid}
          layerOpts={layerOpts}
          layerId={layerId}
          onLayer={chLayer}
          layer={layer}
          us={us}
          showPts={showPts}
          onShowPts={setShowPts}
          canReset={picked.length > 0}
          onResetPts={resetPts}
          mv={mv}
          onMv={setMv}
          onRemove={remove}
        />
      </div>
      <footer className="statusbar">
        <span className="coord">
          {cursor ? gridRef(cursor.x, cursor.y) : "-"}
        </span>
        <span className="muted">{status}</span>
        <span className="spacer" />
        <span className="muted">{HINTS[tool]}</span>
      </footer>
      {confirming && (
        <ConfirmDialog
          title="Очистить карту?"
          text={`С карты ${map.name} будут удалены все объекты: ${objects.length}, линии: ${draws.length}. Отменить это нельзя.`}
          confirm="Очистить"
          onConfirm={clear}
          onCancel={closeConfirm}
        />
      )}
    </div>
  );
}
