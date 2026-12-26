import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { MAPS, mapsInfo } from "./map/maps";
import { click, solve } from "./map/solver";
import { encodeShare } from "./save";
import { tr } from "./i18n";
import { FlagIcon, LayersIcon, UndoIcon, HistoryIcon } from "./components/Icons";
import ToolIcon from "./components/ToolIcon";
import TacticalMap from "./overlay/TacticalMap";
import {
  Candidates,
  CompactObjectives,
  ObjectiveProgress,
  Options,
  Mortar,
  MapPicker,
  OverlayGuide,
  SyncStatus,
} from "./overlay/Panels";
import {
  hotkeyLabel,
  layersFor,
  mapsFor,
  modes,
  readPlan,
  readSelection,
  selection,
  storageKey,
  type Plan,
} from "./overlay/state";
import type { Point } from "./map/coords";
import { loadZones } from "./map/zones";
import type { Zones } from "./map/shapes";
import "./fonts.css";
import "./overlay.css";

const site = "https://elitehub.ru";

export default function Overlay() {
  const [state, setState] = useState(readSelection);
  const { mapId, layerId, mode, picked, side } = state;
  const [history, setHistory] = useState<number[][]>([]);
  const [remote, setRemote] = useState<Plan>();
  const [compact, setCompact] = useState<"full" | "mortar" | "objectives">("full");
  const [hover, setHover] = useState<number | null>(null);
  const [focus, setFocus] = useState<Point | { objective: number } | null>(null);
  const [loadedZones, setZones] = useState<{ mapId: string; zones: Zones }>();
  const zones = loadedZones?.mapId === mapId ? loadedZones.zones : undefined;
  const [hotkey, setHotkey] = useState(
    () => localStorage.getItem("sqp:overlay-hotkey") ?? "CommandOrControl+Shift+O",
  );
  const [grid, setGrid] = useState(localStorage.getItem("sqp:overlay-grid") !== "false");
  const [names, setNames] = useState(localStorage.getItem("sqp:overlay-labels") !== "false");
  const panel = useRef<HTMLElement>(null);
  const map = MAPS.find((m) => m.id === mapId)!;
  const layers = layersFor(mapId, mode);
  const layer = layers.find((l) => l.id === layerId)!;
  const result = solve(layer, picked, side);
  const next = [...result.steps]
    .filter(([id, steps]) => !result.pinned.has(id) && steps.has(result.next))
    .map(([id]) => id);
  const plan = remote?.mapId === mapId ? remote : undefined;
  const other = remote && !plan ? MAPS.find((m) => m.id === remote.mapId) : undefined;
  useEffect(() => {
    let active = true;
    void loadZones(mapId).then(
      (zones) => {
        if (active) setZones({ mapId, zones });
      },
      () => {
        if (active) setZones(undefined);
      },
    );
    return () => {
      active = false;
    };
  }, [mapId]);
  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(state));
  }, [state]);
  useEffect(() => {
    window.overlay?.compact(0);
    const key = localStorage.getItem("sqp:overlay-hotkey");
    void window.overlay?.setHotkey(
      key ?? "CommandOrControl+Shift+O",
      localStorage.getItem("sqp:overlay-pass") ?? "CommandOrControl+Shift+P",
    );
    if (localStorage.getItem("sqp:overlay-autostart") === "1") {
      window.overlay?.setAutostart(false);
      localStorage.removeItem("sqp:overlay-autostart");
    }

    return window.overlay?.onState((data) => {
      if (!data) {
        setRemote(undefined);
        setFocus(null);
        return;
      }
      const value = readPlan(data);
      if (!value) return;
      setRemote(value);
      const layer = mapsInfo[value.mapId]?.layers.find((l) => l.id === value.layerId);
      if (layer?.mode !== "RAAS" && layer?.mode !== "Invasion") return;
      const synced = selection({ ...value, mode: layer.mode });
      if (localStorage.getItem(storageKey) === JSON.stringify(synced)) return;
      setState(synced);
      setHistory([]);
      setHover(null);
      setFocus(null);
    });
  }, []);
  const reset = (changes: Partial<typeof state>) => {
    setHover(null);
    setFocus(null);
    setHistory([]);
    const updated = selection({ mode, side, mapId, ...changes });
    setState(updated);
    if (updated.layerId === layerId) window.overlay?.points(updated);
  };
  function follow() {
    if (!remote) return;
    const source = mapsInfo[remote.mapId]?.layers.find((l) => l.id === remote.layerId);
    const newMode = source?.mode === "RAAS" || source?.mode === "Invasion" ? source.mode : mode;
    reset({ mapId: remote.mapId, mode: newMode, layerId: source?.id });
  }
  function change(points: number[]) {
    setHover(null);
    setHistory((prev) => [...prev.slice(-49), picked]);
    setState({ ...state, picked: points });
    window.overlay?.points({ ...state, picked: points });
    panel.current?.scrollTo(0, 0);
  }
  const choose = (id: number) => change(click(layer, picked, side, id));
  const focusPoint = (id: number) => setFocus({ objective: id });
  const reverse = () => reset({ layerId, side: side === 1 ? 0 : 1 });
  function undo() {
    const updated = { ...state, picked: history.at(-1) ?? picked.slice(0, -1) };
    setState(updated);
    window.overlay?.points(updated);
    setHistory((prev) => prev.slice(0, -1));
    setHover(null);
  }
  function toggleCompact(view: "mortar" | "objectives") {
    if (compact === view) {
      window.overlay?.compact(0);
      setCompact("full");
    } else {
      if (view === "objectives") window.overlay?.compact(500, 438);
      setCompact(view);
    }
    setHover(null);
    setFocus(null);
  }
  async function open() {
    const code = await encodeShare({
      v: 1,
      m: mapId,
      l: layerId,
      u: side,
      p: picked,
      o: [],
      d: [],
    });
    const url = `${import.meta.env.DEV ? location.origin : site}/?overlay=1#p=${code}`;
    if (window.overlay) window.overlay.openExternal(url);
    else window.open(url, "_blank", "noopener");
  }
  const mortar = (
    <Mortar
      connected={!!remote}
      plan={compact === "mortar" ? remote : plan}
      compact={compact === "mortar"}
      toggle={() => toggleCompact("mortar")}
      focus={(m) => {
        setFocus({ ...m });
        document.querySelector(".workspace")?.scrollTo(0, 0);
      }}
      open={open}
    />
  );
  if (compact === "mortar") return <main className="compact">{mortar}</main>;
  if (compact === "objectives")
    return (
      <main className="compact compact-route">
        <CompactObjectives
          map={map}
          mode={mode}
          layerName={layer.id.slice(layer.id.indexOf(mode)).replaceAll("_", " ")}
          result={result}
          candidates={next}
          connected={!!remote}
          choose={choose}
          hover={setHover}
          focusPoint={focusPoint}
          expand={() => toggleCompact("objectives")}
          undo={undo}
          canUndo={!!(picked.length || history.length)}
          mapView={
            <TacticalMap
              {...{
                map,
                layer,
                result,
                side,
                plan,
                hover,
                focus,
                choose,
                reverse,
                grid,
                names,
                zones,
              }}
            />
          }
        />
      </main>
    );
  return (
    <main className="shell">
      <header>
        <div className="brand">
          <img src="./favicon.svg" alt="PE" />
          Squad Planner
        </div>
        <nav>
          {modes.map((m) => (
            <button
              key={m}
              aria-pressed={mode === m}
              onClick={() => {
                if (m !== mode) reset({ mode: m });
              }}
            >
              {m}
            </button>
          ))}
          <button onClick={() => toggleCompact("mortar")} title={tr("Только миномёт")}>
            <ToolIcon id="calc" />
            {tr("Миномёт")}
          </button>
        </nav>
        <SyncStatus connected={!!remote} />
        <Options
          hotkey={hotkey}
          grid={grid}
          names={names}
          save={(key, lines, labels) => {
            setHotkey(key);
            setGrid(lines);
            setNames(labels);
          }}
        />
        <OverlayGuide hotkey={hotkey} />
        {window.overlay && (
          <button
            className="hide"
            onClick={() => window.overlay?.hide()}
            title={tr("Скрыть") + " · " + hotkeyLabel(hotkey)}
          >
            −
          </button>
        )}
      </header>
      <div className="toolbar">
        <MapPicker maps={mapsFor(mode)} map={map} change={(id) => reset({ mapId: id })} />
        <label className="layer">
          <LayersIcon />
          <select
            aria-label={tr("Сменить слой")}
            value={layerId}
            onChange={(e) => reset({ layerId: e.target.value })}
          >
            {layers.map((l) => (
              <option key={l.id} value={l.id}>
                {l.id.slice(l.id.indexOf(mode)).replaceAll("_", " ")}
              </option>
            ))}
          </select>
          <i className="chevron" />
        </label>
        <button
          className="direction"
          title={tr("Сменить направление")}
          aria-pressed={side === 1}
          onClick={reverse}
        >
          <i className={side ? "red" : "blue"} />{" "}
          <span>
            {tr("База")} {side + 1}
          </span>{" "}
          ⇄ <i className={side ? "blue" : "red"} />
        </button>
        <button className="open" onClick={open} title={tr("Открыть на сайте")}>
          <span>{tr("Открыть на сайте")}</span> ↗
        </button>
      </div>
      <div className="workspace">
        <TacticalMap
          {...{ map, layer, result, side, plan, hover, focus, choose, reverse, grid, names, zones }}
        />
        <aside ref={panel}>
          {other && mapsFor(mode).some((m) => m.id === other.id) && (
            <button
              className="follow"
              title={tr("На сайте выбрана карта {map}", { map: other.name })}
              onClick={follow}
            >
              {tr("К карте сайта")} · {other.name} ↗
            </button>
          )}
          <Candidates
            map={map}
            ids={next}
            next={result.next}
            choose={choose}
            hover={setHover}
            compact={false}
            toggleCompact={() => toggleCompact("objectives")}
          />
          {mortar}
        </aside>
      </div>
      <footer>
        <button title={tr("Отменить")} disabled={!picked.length && !history.length} onClick={undo}>
          <UndoIcon />
        </button>
        <button title={tr("Сбросить точки")} disabled={!picked.length} onClick={() => change([])}>
          <HistoryIcon />
        </button>
        <div className="progress-title">
          <FlagIcon />
          <span>{tr("Точки")}</span> {result.pinned.size} / {result.last}
        </div>
        <ObjectiveProgress {...{ map, result, focusPoint }} className="progress" />
        {window.overlay && (
          <button
            className="keys"
            onClick={() => window.overlay?.hide()}
            title={tr("Показать или скрыть окно")}
          >
            <kbd>{hotkeyLabel(hotkey)}</kbd>
          </button>
        )}
      </footer>
    </main>
  );
}

createRoot(document.getElementById("overlay-root")!).render(<Overlay />);
