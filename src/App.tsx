import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type WheelEvent,
} from "react";
import ConfirmDialog from "./components/ConfirmDialog";
import GroupEditor from "./components/GroupEditor";
import Dropdown from "./components/Dropdown";
import type { Drawing } from "./drawings";
import type { MoveClass } from "./speeds";
import GameMap from "./components/GameMap";
import LineSpeed from "./components/LineSpeed";
import Palette from "./components/Palette";
import Sidebar from "./components/Sidebar";
import SimBar from "./components/SimBar";
import Toolbar from "./components/Toolbar";
import type { Point } from "./map/coords";
import { gridRef } from "./map/grid";
import CurPoints from "./components/CurPoints";
import { MAPS, mapsInfo } from "./map/maps";
import { decodeShare, encodeShare, loadLocal, saveLocal } from "./save";
import {
  objectInfo,
  sideInfo,
  tidyGroups,
  type Placed,
  type Side,
} from "./objects";
import { TOOLS, type ToolId } from "./tools";
import { TOUCH } from "./touch";
import { stop } from "./sim";
import { savePng } from "./png";
import { NO_TEAMS, type Teams } from "./units";

const EMPTY: Placed[] = [];
const NO_NAMES: Record<number, string> = {};
const NO_LINES: Drawing[] = [];
const HINTS: Record<ToolId, string> = {
  pan: "ЛКМ: двигать, ПКМ: удалить, Shift+ЛКМ: повернуть, Ctrl+рамка: выделить, G: группа",
  select: "Рамка: выделить, Ctrl: добавить. G: группа. Del: удалить",
  place: "ЛКМ: поставить, Esc: выйти",
  arrow: "Клик: начало, клик: конец. ПКМ: отмена",
  route: "Клики: точки. Двойной клик, Enter или ПКМ: закончить. Backspace: убрать точку",
  eraser: "Клик по объекту или линии: удалить",
};
const TAP_HINTS: Record<ToolId, string> = {
  pan: "Тап по линии: время. Долгое нажатие: удалить",
  select: "Тап по значку: выделить. Тап мимо: снять",
  place: "Тап: поставить",
  arrow: "Тап: начало, тап: конец",
  route: "Тапы: точки, потом «Готово»",
  eraser: "Тап по объекту или линии: удалить",
};
const ROTATE_STEP = 15;
const MAP_OPTIONS = MAPS.map((m) => ({ value: m.id, label: m.name }));
const firstLayer = (id: string) => mapsInfo[id]?.layers[0]?.id ?? "";

const hasMap = (id?: string) => !!id && MAPS.some((m) => m.id === id);

export default function App() {
  const [init] = useState(loadLocal);
  const [mapId, setMapId] = useState(
    hasMap(init?.mapId) ? init!.mapId : MAPS[0].id,
  );
  const [tool, setTool] = useState<ToolId>("pan");
  const [side, setSide] = useState<Side>("blue");
  const [mv, setMv] = useState<MoveClass>("logi");
  const [selected, setSelected] = useState<string | null>(null);
  const [plans, setPlans] = useState<Record<string, Placed[]>>(
    init?.plans ?? {},
  );
  const [lines, setLines] = useState<Record<string, Drawing[]>>(
    init?.lines ?? {},
  );
  const [showGrid, setShowGrid] = useState(true);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const [toDelete, setToDelete] = useState<string[] | null>(null);
  const [layerId, setLayerId] = useState(
    init?.layerId ?? firstLayer(hasMap(init?.mapId) ? init!.mapId : MAPS[0].id),
  );
  const [picked, setPicked] = useState<number[]>(init?.picked ?? []);
  const [us, setUs] = useState<0 | 1>(init?.us ?? 0);
  const [teams, setTeams] = useState<Teams>(init?.teams ?? NO_TEAMS);
  const [gnames, setGnames] = useState<Record<string, Record<number, string>>>(
    init?.gnames ?? {},
  );
  const [msg, setMsg] = useState<string | null>(null);
  const [showPts, setShowPts] = useState(true);
  const [drawer, setDrawer] = useState<"l" | "r" | null>(null);
  const hovered = useRef<string | null>(null);
  const map = MAPS.find((m) => m.id === mapId)!;
  const objects = plans[mapId] ?? EMPTY;
  const draws = lines[mapId] ?? NO_LINES;
  const names = gnames[mapId] ?? NO_NAMES;
  const selIds = useMemo(
    () => new Set(sel.filter((id) => objects.some((o) => o.id === id))),
    [sel, objects],
  );
  const data = mapsInfo[mapId];
  const layers = data?.layers ?? [];
  const layer = layers.find((l) => l.id === layerId);
  const layerOpts = layers.map((l) => ({ value: l.id, label: l.id }));

  const flash = useCallback((text: string) => {
    setMsg(text);
    window.setTimeout(() => setMsg(null), 3000);
  }, []);

  useEffect(() => stop(), [mapId]);

  useEffect(() => {
    saveLocal({ mapId, layerId, us, picked, plans, lines, teams, gnames });
  }, [mapId, layerId, us, picked, plans, lines, teams, gnames]);

  useEffect(() => {
    const m = window.location.hash.match(/^#p=(.+)$/);
    if (!m) return;
    decodeShare(m[1]).then((s) => {
      history.replaceState(null, "", window.location.pathname + window.location.search);
      if (!s || !hasMap(s.m)) {
        flash("Ссылка повреждена");
        return;
      }
      setMapId(s.m);
      setLayerId(s.l);
      setUs(s.u);
      setPicked(s.p);
      setPlans((p) => ({ ...p, [s.m]: s.o }));
      setLines((p) => ({ ...p, [s.m]: s.d }));
      if (s.t) setTeams(s.t);
      setGnames((p) => ({ ...p, [s.m]: s.gn ?? {} }));
      flash("План загружен из ссылки");
    });
  }, [flash]);

  const stage = useRef<HTMLDivElement>(null);
  const png = async () => {
    if (!stage.current) return;
    try {
      await savePng(stage.current, `${map.name} ${layerId}`.trim());
      flash("Картинка сохранена");
    } catch {
      flash("Не удалось сохранить картинку");
    }
  };

  const share = async () => {
    const code = await encodeShare({
      v: 1,
      m: mapId,
      l: layerId,
      u: us,
      p: picked,
      o: objects,
      d: draws,
      t: teams,
      gn: names,
    });
    const url = `${window.location.origin}${window.location.pathname}#p=${code}`;
    try {
      await navigator.clipboard.writeText(url);
      flash("Ссылка скопирована");
    } catch {
      window.prompt("Скопируй ссылку:", url);
    }
  };

  const chMap = (id: string) => {
    setMapId(id);
    setLayerId(firstLayer(id));
    setPicked([]);
    setUs(0);
    setSel([]);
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
      setPlans((p) => ({ ...p, [mapId]: tidyGroups(fn(p[mapId] ?? EMPTY)) })),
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
      else if (tool === "pan") setSel([]);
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
  const moveGroup = useCallback(
    (ids: string[], dx: number, dy: number) =>
      edit((list) =>
        list.map((o) =>
          ids.includes(o.id)
            ? {
                ...o,
                x: Math.min(Math.max(o.x + dx, 0), map.width - 1),
                y: Math.min(Math.max(o.y + dy, 0), map.height - 1),
              }
            : o,
        ),
      ),
    [edit, map.width, map.height],
  );
  const select = useCallback(
    (ids: string[], add: boolean) => {
      const gs = new Set(objects.filter((o) => ids.includes(o.id)).map((o) => o.g));
      const full = objects
        .filter((o) => ids.includes(o.id) || (o.g && gs.has(o.g)))
        .map((o) => o.id);
      setSel((prev) => {
        if (!add) return full;
        if (ids.length === 1 && full.every((id) => prev.includes(id)))
          return prev.filter((id) => !full.includes(id));
        return [...new Set([...prev, ...full])];
      });
    },
    [objects],
  );
  const selGroup = useMemo(() => {
    const g = objects.find((o) => selIds.has(o.id))?.g;
    const members = objects.filter((o) => g && o.g === g);
    return g && members.length === selIds.size ? g : null;
  }, [objects, selIds]);
  const editNames = useCallback(
    (fn: (m: Record<number, string>) => void) =>
      setGnames((p) => {
        const m = { ...(p[mapId] ?? {}) };
        fn(m);
        return { ...p, [mapId]: m };
      }),
    [mapId],
  );
  const toggleGroup = useCallback(() => {
    if (selGroup) {
      edit((list) => list.map((o) => (o.g === selGroup ? { ...o, g: undefined } : o)));
      editNames((m) => delete m[selGroup]);
      setSel([]);
      return;
    }
    if (selIds.size < 2) return;
    const left = new Map<number, number>();
    for (const o of objects)
      if (o.g && !selIds.has(o.id)) left.set(o.g, (left.get(o.g) ?? 0) + 1);
    let n = 1;
    while ((left.get(n) ?? 0) >= 2) n++;
    edit((list) =>
      list.map((o) =>
        selIds.has(o.id)
          ? { ...o, g: n }
          : o.g && (left.get(o.g) ?? 0) < 2
            ? { ...o, g: undefined }
            : o,
      ),
    );
    editNames((m) => delete m[n]);
  }, [selGroup, selIds, objects, edit, editNames]);
  const renumber = (to: number) => {
    if (!selGroup || to === selGroup) return;
    const from = selGroup;
    edit((list) => list.map((o) => (o.g === from ? { ...o, g: to } : o)));
    editNames((m) => {
      if (m[from]) m[to] = m[from];
      else delete m[to];
      delete m[from];
    });
  };
  const dropMember = (id: string) => {
    edit((list) => list.map((o) => (o.id === id ? { ...o, g: undefined } : o)));
    setSel((p) => p.filter((x) => x !== id));
  };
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
  const removeMany = useCallback(
    (ids: string[]) => {
      edit((list) => list.filter((o) => !ids.includes(o.id)));
      setSel([]);
    },
    [edit],
  );
  const askRemove = useCallback(
    (ids: string[]) => (ids.length > 3 ? setToDelete(ids) : removeMany(ids)),
    [removeMany],
  );
  const removeObj = useCallback(
    (id: string) =>
      selIds.has(id) && selIds.size > 1 ? askRemove([...selIds]) : remove(id),
    [selIds, askRemove, remove],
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
  const editLine = useCallback(
    (id: string, patch: Partial<Drawing>) =>
      setLines((p) => ({
        ...p,
        [mapId]: (p[mapId] ?? []).map((d) => (d.id === id ? { ...d, ...patch } : d)),
      })),
    [mapId],
  );
  const hover = useCallback((id: string | null) => {
    hovered.current = id;
  }, []);
  const closeConfirm = useCallback(() => setConfirming(false), []);
  const closeDelete = useCallback(() => setToDelete(null), []);
  const clear = () => {
    edit(() => EMPTY);
    setLines((p) => ({ ...p, [mapId]: [] }));
    setConfirming(false);
    stop();
  };

  const pick = (type: string) => {
    const same = tool === "place" && type === selected;
    setSelected(same ? null : type);
    setTool(same ? "pan" : "place");
    setDrawer(null);
  };
  const chTool = (t: ToolId) => {
    setTool(t);
    setDrawer(null);
  };
  const flip = (d: "l" | "r") => setDrawer((p) => (p === d ? null : d));

  const onWheel = (e: WheelEvent) => {
    const onMarker = (e.target as Element).closest(".obj-marker");
    if (!e.shiftKey || !onMarker || !hovered.current) return;
    e.stopPropagation();
    rotate(hovered.current, Math.sign(e.deltaY || e.deltaX) * ROTATE_STEP);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setTool("pan");
        setSel([]);
      }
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!selIds.size || e.target instanceof HTMLInputElement) return;
      if (e.key === "Delete") askRemove([...selIds]);
      if (e.code === "KeyG" && !e.ctrlKey && !e.altKey) toggleGroup();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selIds, askRemove, toggleGroup]);

  const status =
    tool === "place" && selected
      ? `Вставка: ${objectInfo(selected).name} (${sideInfo(side).name})`
      : TOOLS.find((t) => t.id === tool)?.name;

  return (
    <div className="app">
      <header className="topbar">
        <button className="mob" title="Инструменты" onClick={() => flip("l")}>
          ☰
        </button>
        <span className="logo">
          Squad Planner <b>[PE]</b>
        </span>
        <Dropdown value={mapId} options={MAP_OPTIONS} onChange={chMap} />
        <div className="spacer" />
        <button
          disabled={!objects.length && !draws.length}
          title="Очистить карту"
          onClick={() => setConfirming(true)}
        >
          <span className="ic">🗑</span>
          <span className="txt">Очистить карту</span>
        </button>
        <button title="Поделиться" onClick={share}>
          <span className="ic">🔗</span>
          <span className="txt">Поделиться</span>
        </button>
        <button title="Сохранить картинкой (PNG)" onClick={png}>
          <span className="ic">🖼</span>
          <span className="txt">PNG</span>
        </button>
        <button className="mob" title="Слой и настройки" onClick={() => flip("r")}>
          ⚙
        </button>
      </header>
      <div className="main">
        {drawer && <div className="shade" onClick={() => setDrawer(null)} />}
        <aside className={drawer === "l" ? "panel leftbar open" : "panel leftbar"}>
          <Toolbar tool={tool} onChange={chTool} />
          {(tool === "arrow" || tool === "route") && (
            <LineSpeed mv={mv} onChange={setMv} />
          )}
          <Palette
            side={side}
            selected={tool === "place" ? selected : null}
            onSide={setSide}
            onSelect={pick}
          />
        </aside>
        <div
          ref={stage}
          className={tool === "pan" ? "stage" : "stage drawing"}
          data-tool={tool}
          onWheelCapture={onWheel}
        >
          <GameMap
            key={map.id}
            imageUrl={map.image}
            width={map.width}
            height={map.height}
            showGrid={showGrid}
            objects={objects}
            selected={selIds}
            groupNames={names}
            drawings={draws}
            side={side}
            mv={mv}
            tool={tool}
            onCursor={setCursor}
            onClick={place}
            onMove={move}
            onMoveGroup={moveGroup}
            onRotate={setAngle}
            onRemove={removeObj}
            onSelect={select}
            onHover={hover}
            onDraw={addLine}
            onRemoveDrawing={removeLine}
            onEditDrawing={editLine}
          >
            {ptsLayer}
          </GameMap>
          <SimBar drawings={draws} />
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
          teams={teams}
          onTeams={setTeams}
          onRemove={remove}
          open={drawer === "r"}
          editor={
            selGroup ? (
              <GroupEditor
                num={selGroup}
                name={names[selGroup] ?? ""}
                members={objects.filter((o) => o.g === selGroup)}
                used={[...new Set(objects.map((o) => o.g ?? 0))].filter(
                  (g) => g && g !== selGroup,
                )}
                onName={(v) => editNames((m) => (m[selGroup] = v))}
                onNum={renumber}
                onDrop={dropMember}
                onUngroup={toggleGroup}
                onDelete={() => askRemove([...selIds])}
              />
            ) : null
          }
        />
      </div>
      <footer className="statusbar">
        <span className="coord">
          {cursor ? gridRef(cursor.x, cursor.y) : "-"}
        </span>
        {msg ? (
          <span className="flash">{msg}</span>
        ) : (
          <span className="muted">{status}</span>
        )}
        {selIds.size > 0 && (
          <span className="flash">Выделено: {selIds.size}</span>
        )}
        {(selGroup || selIds.size > 1) && (
          <button className="mini" onClick={toggleGroup}>
            {selGroup ? `Разъединить группу ${selGroup} (G)` : "Объединить (G)"}
          </button>
        )}
        <span className="spacer" />
        <span className="muted hint">{(TOUCH ? TAP_HINTS : HINTS)[tool]}</span>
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
      {toDelete && (
        <ConfirmDialog
          title="Удалить выделенное?"
          text={`Будут удалены объекты: ${toDelete.length}.`}
          confirm="Удалить"
          onConfirm={() => {
            removeMany(toDelete);
            setToDelete(null);
          }}
          onCancel={closeDelete}
        />
      )}
    </div>
  );
}
