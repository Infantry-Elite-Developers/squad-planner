import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { MAPS, mapsInfo } from "./map/maps";
import { click, solve } from "./map/solver";
import { encodeShare } from "./save";
import type { Layer } from "./data/types";
import "./overlay.css";

type OverlayBridge = {
  hide: () => void;
  toggleClickThrough: () => void;
  openExternal: (url: string) => void;
  setAutostart: (enabled: boolean) => void;
  setHotkey: (value: string) => void;
  onState: (callback: (state: RemoteState) => void) => void;
};

declare global {
  interface Window {
    overlay?: OverlayBridge;
  }
}

const SITE = "https://elite.myftp.org";
const RAAS_MAPS = MAPS.filter((item) => mapsInfo[item.id]?.layers.some((layer) => layer.mode === "RAAS"));
const PLAY_MAPS = MAPS.filter((item) => mapsInfo[item.id]?.layers.some((layer) => layer.mode === "RAAS" || layer.mode === "Invasion"));
const firstMap = RAAS_MAPS[0].id;
const STORAGE_KEY = "sqp:overlay-state";
const COPY = {
  en: { map: "Map", layer: "Layer", direction: "Direction", next: "Next", selected: "selected", reset: "Reset", open: "Open layer", hide: "Hide", settings: "Settings", autostart: "Start with Squad", hotkey: "Hotkey", save: "Save", language: "Language", close: "Close", overlay: "RAAS overlay", main: "Main", showHide: "Ctrl+Shift+O show/hide" },
  ru: { map: "Карта", layer: "Слой", direction: "Направление", next: "Следующая", selected: "выбрано", reset: "Сбросить", open: "Открыть слой", hide: "Скрыть", settings: "Настройки", autostart: "Запускать со Squad", hotkey: "Горячая клавиша", save: "Сохранить", language: "Язык", close: "Закрыть", overlay: "Оверлей RAAS", main: "Главная", showHide: "Ctrl+Shift+O показать/скрыть" },
} as const;

type Language = "en" | "ru";
type Mode = "RAAS" | "Invasion";
type OverlayState = {
  mapId: string;
  layerId: string;
  picked: number[];
  side: 0 | 1;
  mode?: Mode;
};
type RemoteState = { mapId: string; objects?: Array<{ id: string; type: string; side: string; x: number; y: number }>; zones?: Array<{ id: string; kind: string; a: { x: number; y: number }; b: { x: number; y: number } }>; guns?: Array<{ id: string; n: number; x: number; y: number; c: string; radius?: number }>; marks?: Array<{ id: string; n: number; x: number; y: number; name: string; c?: string }>; shots?: Array<{ id: string; bearing: number; dist: number; tof: number; valid: boolean }> };

function readState(): Partial<OverlayState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) as Partial<OverlayState> : {};
  } catch {
    return {};
  }
}

function layerName(layer: Layer) {
  return layer.id.replaceAll("_", " ");
}

function Overlay() {
  const [language, setLanguage] = useState<"en" | "ru">(() => localStorage.getItem("sqp:overlay-language") === "ru" ? "ru" : "en");
  const text = COPY[language];
  const saved = useMemo(readState, []);
  const savedMap = typeof saved.mapId === "string" && mapsInfo[saved.mapId] ? saved.mapId : firstMap;
  const savedMode: Mode = saved.mode === "Invasion" ? "Invasion" : "RAAS";
  const savedLayers = mapsInfo[savedMap].layers.filter((item) => item.mode === savedMode);
  const savedLayer = typeof saved.layerId === "string" && savedLayers.some((item) => item.id === saved.layerId)
    ? saved.layerId
    : savedLayers[0].id;
  const [mapId, setMapId] = useState(savedMap);
  const [layerId, setLayerId] = useState(savedLayer);
  const [picked, setPicked] = useState<number[]>(Array.isArray(saved.picked) ? saved.picked : []);
  const [side, setSide] = useState<0 | 1>(saved.side === 1 ? 1 : 0);
  const [mode, setMode] = useState<Mode>(savedMode);
  const [settings, setSettings] = useState(false);
  const [autostart, setAutostart] = useState(() => localStorage.getItem("sqp:overlay-autostart") === "1");
  const [hotkey, setHotkey] = useState(() => localStorage.getItem("sqp:overlay-hotkey") ?? "CommandOrControl+Shift+O");
  const [remote, setRemote] = useState<RemoteState | null>(null);
  const [showMap, setShowMap] = useState(true);
  const map = MAPS.find((item) => item.id === mapId) ?? RAAS_MAPS[0];
  const data = mapsInfo[mapId];
  const layers = data?.layers.filter((item) => item.mode === mode) ?? [];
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

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ mapId, layerId, picked, side, mode }));
  }, [mapId, layerId, picked, side, mode]);

  useEffect(() => {
    window.overlay?.onState((state) => setRemote(state));
  }, []);

  const changeMap = (id: string) => {
    const next = mapsInfo[id]?.layers.find((item) => item.mode === mode)?.id ?? "";
    setMapId(id);
    setLayerId(next);
    setPicked([]);
  };

  const changeMode = (next: Mode) => {
    const nextLayer = data?.layers.find((item) => item.mode === next)?.id ?? "";
    setMode(next);
    setLayerId(nextLayer);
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

  const openLayer = async () => {
    if (!layer) return;
    const code = await encodeShare({ v: 1, m: mapId, l: layer.id, u: side, p: picked, o: [], d: [] });
    window.overlay?.openExternal(`${SITE}/?overlay=1#p=${code}`);
  };

  const saveSettings = () => {
    localStorage.setItem("sqp:overlay-autostart", autostart ? "1" : "0");
    localStorage.setItem("sqp:overlay-hotkey", hotkey);
    window.overlay?.setAutostart(autostart);
    window.overlay?.setHotkey(hotkey);
    setSettings(false);
  };

  return (
    <main className="overlay-shell">
      <header className="overlay-titlebar">
        <strong>Squad Planner</strong>
        <span>{text.overlay}</span>
        <div className="overlay-actions"><button className="settings-link" type="button" onClick={() => setSettings(true)}>{text.settings}</button>          <button type="button" onClick={() => window.overlay?.hide()} title={text.hide}>{text.hide}</button>
        </div>
      </header>
      {showMap && <section className="overlay-controls">
        <div className="overlay-mode" role="tablist">
          {(["RAAS", "Invasion"] as Mode[]).map((item) => <button key={item} type="button" className={mode === item ? "active" : ""} onClick={() => changeMode(item)}>{item}</button>)}
        </div>
        <label>
          {text.map}
          <select value={mapId} onChange={(event) => changeMap(event.target.value)}>
            {PLAY_MAPS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label>
          {text.layer}
          <select value={layerId} onChange={(event) => changeLayer(event.target.value)}>
            {layers.map((item) => <option key={item.id} value={item.id}>{layerName(item)}</option>)}
          </select>
        </label>
        <label>
          {text.direction}
          <select value={side} onChange={(event) => { setSide(Number(event.target.value) as 0 | 1); setPicked([]); }}>
            <option value="0">{text.main} →</option>
            <option value="1">← {text.main}</option>
          </select>
        </label>
      </section>}
      {showMap && <section className="overlay-status">
        <span>{layer?.mode ?? ""}</span>
        <span>{text.next} {result?.next ?? 1}</span>
        <span>{picked.length} {text.selected}</span>
      </section>}
      {showMap && <><div className="overlay-language" role="group" aria-label="Language"><button type="button" className={language === "en" ? "active" : ""} onClick={() => { setLanguage("en"); localStorage.setItem("sqp:overlay-language", "en"); }}>EN</button><button type="button" className={language === "ru" ? "active" : ""} onClick={() => { setLanguage("ru"); localStorage.setItem("sqp:overlay-language", "ru"); }}>RU</button></div>
      <section className="overlay-map" style={{ backgroundImage: `url(${SITE}${map.image})` }}>
        {data.points.map((point, id) => {
          const pointSteps = result?.steps.get(id);
          const step = result?.pinned.get(id) ?? (pointSteps ? [...pointSteps].sort((a, b) => a - b).join("/") : undefined);
          const selected = picked.includes(id);
          const next = available.has(id);
          if (!selected && !next && !pointSteps?.size) return null;
          return (
            <button
              key={point.name}
              type="button"
              className={`overlay-point${selected ? " selected" : ""}${next ? " next" : ""}`}
              style={{ left: `${(point.x / map.width) * 100}%`, top: `${(point.y / map.height) * 100}%` }}
              onClick={() => choosePoint(id)}
              title={point.name}
            >
              <span className="overlay-point-number">{step ?? ""}</span><span className="overlay-point-name">{point.name}</span>
            </button>
          );
        })}
        {remote?.mapId === mapId && remote.objects?.map((object) => <span key={object.id} className={`remote-marker ${object.side}`} style={{ left: `${(object.x / map.width) * 100}%`, top: `${(object.y / map.height) * 100}%` }} title={object.type} />)}
        {remote?.mapId === mapId && remote.zones?.map((zone) => <span key={zone.id} className="remote-zone" style={{ left: `${(zone.a.x / map.width) * 100}%`, top: `${(zone.a.y / map.height) * 100}%` }} />)}
        {remote?.mapId === mapId && remote.guns?.map((gun) => <span key={gun.id} className="remote-gun-wrap" style={{ left: `${(gun.x / map.width) * 100}%`, top: `${(gun.y / map.height) * 100}%`, width: `${((gun.radius ?? 0) * 2 / map.width) * 100}%`, height: `${((gun.radius ?? 0) * 2 / map.height) * 100}%` }}><span className="remote-radius" style={{ borderColor: gun.c, backgroundColor: `${gun.c}18` }} /><span className="remote-gun" style={{ borderColor: gun.c }}><b>{gun.n}</b></span></span>)}
        {remote?.mapId === mapId && remote.marks?.map((mark) => { const shot = remote.shots?.find((item) => item.id === mark.id); const color = shot && !shot.valid ? "#777" : mark.c ?? "#ff4fd8"; return <span key={mark.id} className={`remote-mark${shot && !shot.valid ? " unavailable" : ""}`} style={{ left: `${(mark.x / map.width) * 100}%`, top: `${(mark.y / map.height) * 100}%`, backgroundColor: color, borderColor: color }}><b>{mark.n}</b><em>{mark.name}</em></span>; })}
      </section></>}
      {remote?.mapId === mapId && remote.shots?.length ? <section className="overlay-shot-table"><div className="overlay-shot-head"><strong>Миномёт</strong><button type="button" onClick={() => setShowMap((value) => !value)}>{showMap ? "Свернуть карту" : "Развернуть карту"}</button></div><div className="overlay-shot-row overlay-shot-label"><span>Цель</span><span>Азимут</span><span>Дальность</span></div>{remote.shots.map((shot) => { const mark = remote.marks?.find((item) => item.id === shot.id); return <div className={`overlay-shot-row${shot.valid ? "" : " unavailable"}`} key={shot.id}><span>{mark?.n ?? "—"} {mark?.name ?? ""}</span><span>{shot.valid ? `${shot.bearing.toFixed(1)}°` : "—"}</span><span>{shot.valid ? `${Math.round(shot.dist)} м` : "Не достать"}</span></div>; })}</section> : null}
      <footer className="overlay-footer">
        <button type="button" onClick={() => setPicked([])}>{text.reset}</button>
        <button type="button" className="primary" onClick={openLayer}>{text.open}</button>
        <small>{text.showHide}</small>
      </footer>
      {settings && <div className="overlay-settings"><div className="overlay-settings-head"><strong>{text.settings}</strong><button type="button" onClick={() => setSettings(false)} aria-label={text.close}>×</button></div><label><span>{text.language}</span><select value={language} onChange={(event) => { const value = event.target.value as Language; setLanguage(value); localStorage.setItem("sqp:overlay-language", value); }}><option value="ru">Русский</option><option value="en">English</option></select></label><label className="overlay-check"><input type="checkbox" checked={autostart} onChange={(event) => setAutostart(event.target.checked)} /><span>{text.autostart}</span></label><label><span>{text.hotkey}</span><input value={hotkey} onChange={(event) => setHotkey(event.target.value)} /></label><button type="button" className="primary" onClick={saveSettings}>{text.save}</button></div>}
    </main>
  );
}

createRoot(document.getElementById("overlay-root")!).render(<Overlay />);
