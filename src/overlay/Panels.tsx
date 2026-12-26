import { useEffect, useRef, useState, type ReactNode } from "react";
import thumbs from "virtual:thumbs";
import { FlagIcon, MapIcon, GearIcon, UndoIcon } from "../components/Icons";
import ToolIcon from "../components/ToolIcon";
import { tr } from "../i18n";
import { mapsInfo, type MapInfo } from "../map/maps";
import { gridRef } from "../map/grid";
import { hotkeyLabel, type Plan, type Target, type UpdateState } from "./state";
import type { Solved } from "../map/solver";

export function OverlayGuide({ hotkey }: { hotkey: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [pass, setPass] = useState("CommandOrControl+Shift+P");
  const open = () => {
    setPass(localStorage.getItem("sqp:overlay-pass") ?? "CommandOrControl+Shift+P");
    ref.current?.showModal();
  };
  useEffect(() => {
    if (localStorage.getItem("sqp:overlay-guide-seen") === "1") return;
    const timer = window.setTimeout(() => ref.current?.showModal(), 450);
    localStorage.setItem("sqp:overlay-guide-seen", "1");
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <>
      <button className="overlay-help" title={tr("Гайд по оверлею")} onClick={open}>
        ?
      </button>
      <dialog
        ref={ref}
        onClick={(event) => {
          if (event.target === ref.current) ref.current.close();
        }}
      >
        <section className="overlay-guide">
          <div className="dialog-heading">
            <h2>{tr("Гайд по оверлею")}</h2>
            <button title={tr("Закрыть")} onClick={() => ref.current?.close()}>
              ×
            </button>
          </div>
          <p>{tr("Оверлей показывает точки RAAS и миномётные данные поверх игры.")}</p>
          <div className="guide-shortcuts">
            <div>
              <kbd>{hotkeyLabel(hotkey)}</kbd>
              <span>{tr("Показать или скрыть окно")}</span>
            </div>
            {window.overlay && (
              <div>
                <kbd>{hotkeyLabel(pass)}</kbd>
                <span>{tr("Клики сквозь окно")}</span>
              </div>
            )}
          </div>
          <p>
            {tr(
              "Когда сквозные клики включены, нажатия уходят в игру. Нажмите сочетание ещё раз, чтобы управлять оверлеем.",
            )}
          </p>
          <ul>
            <li>{tr("Клик по точке выбирает её в маршруте.")}</li>
            <li>{tr("Перетаскивайте карту для перемещения, колесо мыши меняет масштаб.")}</li>
            <li>{tr("Точки и миномётные метки синхронизируются с открытым планировщиком.")}</li>
          </ul>
          <button className="primary" onClick={() => ref.current?.close()}>
            {tr("Понятно")}
          </button>
        </section>
      </dialog>
    </>
  );
}

export function MapPicker({
  maps,
  map,
  change,
}: {
  maps: MapInfo[];
  map: MapInfo;
  change: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const ref = useRef<HTMLDialogElement>(null);
  const items = maps.filter((m) => m.name.toLowerCase().includes(query.trim().toLowerCase()));
  function pick(id: string) {
    if (id !== map.id) change(id);
    ref.current?.close();
  }
  return (
    <>
      <button
        className="map-pick"
        title={tr("Сменить карту")}
        onClick={() => {
          setQuery("");
          ref.current?.showModal();
        }}
      >
        <MapIcon />
        <strong>{map.name}</strong>
        <i className="chevron" />
      </button>
      <dialog
        ref={ref}
        className="picker"
        onClick={(e) => {
          if (e.target === ref.current) ref.current.close();
        }}
      >
        <section>
          <div className="dialog-heading">
            <input
              type="search"
              autoFocus
              placeholder={tr("Поиск карты")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && items.length) {
                  e.preventDefault();
                  pick(items[0].id);
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  ref.current?.close();
                }
              }}
            />
            <button title={tr("Закрыть")} onClick={() => ref.current?.close()}>
              ×
            </button>
          </div>
          <div className="map-options">
            {items.map((m) => (
              <button key={m.id} aria-pressed={map.id === m.id} onClick={() => pick(m.id)}>
                <Preview map={m} />
                {m.name}
              </button>
            ))}
            {!items.length && <p>{tr("Карта не найдена")}</p>}
          </div>
        </section>
      </dialog>
    </>
  );
}

function Shortcut({
  label,
  keyValue: key,
  change: setKey,
}: {
  label: string;
  keyValue: string;
  change: (value: string) => void;
}) {
  return (
    <label>
      {label}
      <input
        className="shortcut"
        readOnly
        value={hotkeyLabel(key)}
        title={tr("Нажмите сочетание клавиш")}
        onKeyDown={(e) => {
          if (e.key === "Tab" || e.key === "Escape") return;
          e.preventDefault();
          if (!/^(Key[A-Z]|Digit[0-9]|F([1-9]|1[0-2]))$/.test(e.code)) return;
          if (!e.ctrlKey && !e.altKey && !e.code.startsWith("F")) return;
          setKey(
            [
              e.ctrlKey && "CommandOrControl",
              e.altKey && "Alt",
              e.shiftKey && "Shift",
              e.code.replace(/^(Key|Digit)/, ""),
            ]
              .filter(Boolean)
              .join("+"),
          );
        }}
      />
    </label>
  );
}

function Preview({ map }: { map: MapInfo }) {
  const thumb = thumbs[map.image];
  if (thumb) return <img className="preview" alt="" loading="lazy" src={"." + thumb} />;
  const size = 4096;
  const cols = Math.ceil(map.width / size);
  const rows = Math.ceil(map.height / size);
  return (
    <span className="preview">
      {Array.from({ length: cols * rows }, (_, i) => {
        const x = i % cols,
          y = Math.floor(i / cols);
        return (
          <img
            key={i}
            alt=""
            loading="lazy"
            src={`./tiles/${map.id}/0/${x}/${y}.webp`}
            style={{
              width: (100 * size) / map.width + "%",
              height: (100 * size) / map.height + "%",
              left: (100 * x * size) / map.width + "%",
              top: (100 * y * size) / map.height + "%",
            }}
          />
        );
      })}
    </span>
  );
}

export function Options({
  hotkey,
  save,
  grid,
  names,
}: {
  hotkey: string;
  save: (key: string, grid: boolean, names: boolean) => void;
  grid: boolean;
  names: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [update, setUpdate] = useState<UpdateState>();
  useEffect(() => window.overlay?.onUpdate?.(setUpdate), []);
  const [pass, setPass] = useState("CommandOrControl+Shift+P");
  const [key, setKey] = useState(hotkey);
  const [error, setError] = useState(false);
  const [language, setLanguage] = useState(localStorage.getItem("sqp:overlay-language") ?? "ru");
  const [auto, setAuto] = useState(localStorage.getItem("sqp:overlay-squad") === "1");
  const [lines, setLines] = useState(grid);
  const [labels, setLabels] = useState(names);
  async function submit() {
    if (window.overlay && !(await window.overlay.setHotkey(key, pass))) {
      setError(true);
      return;
    }
    if (auto !== (localStorage.getItem("sqp:overlay-squad") === "1"))
      window.overlay?.setAutostart(auto);
    localStorage.setItem("sqp:overlay-squad", auto ? "1" : "0");
    localStorage.setItem("sqp:overlay-hotkey", key);
    localStorage.setItem("sqp:overlay-pass", pass);
    localStorage.setItem("sqp:overlay-language", language);
    localStorage.setItem("sqp:overlay-grid", String(lines));
    localStorage.setItem("sqp:overlay-labels", String(labels));
    save(key, lines, labels);
    ref.current?.close();
    if (document.documentElement.lang !== language) location.reload();
  }
  return (
    <>
      <button
        className="settings"
        data-ready={update?.status === "ready"}
        title={tr("Настройки")}
        onClick={() => {
          setKey(hotkey);
          setPass(localStorage.getItem("sqp:overlay-pass") ?? "CommandOrControl+Shift+P");
          setLines(grid);
          setLabels(names);
          setError(false);
          setLanguage(document.documentElement.lang);
          setAuto(localStorage.getItem("sqp:overlay-squad") === "1");
          ref.current?.showModal();
        }}
      >
        <GearIcon />
        <span>{tr("Настройки")}</span>
      </button>
      <dialog
        ref={ref}
        onClick={(e) => {
          if (e.target === ref.current) ref.current.close();
        }}
      >
        <section>
          <div className="dialog-heading">
            <h2>{tr("Настройки")}</h2>
            <button title={tr("Закрыть")} onClick={() => ref.current?.close()}>
              ×
            </button>
          </div>
          <label>
            {tr("Язык")}
            <select value={language} onChange={(e) => setLanguage(e.target.value)}>
              <option value="ru">Русский</option>
              <option value="en">English</option>
            </select>
          </label>
          <label>
            {tr("Сетка 300 м")}
            <input type="checkbox" checked={lines} onChange={(e) => setLines(e.target.checked)} />
          </label>
          <label>
            {tr("Названия точек")}
            <input type="checkbox" checked={labels} onChange={(e) => setLabels(e.target.checked)} />
          </label>
          {window.overlay && (
            <>
              <label>
                {tr("Запускать вместе со Squad")}
                <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
              </label>

              <Shortcut label={tr("Показать или скрыть окно")} keyValue={key} change={setKey} />
              <Shortcut label={tr("Клики сквозь окно")} keyValue={pass} change={setPass} />
              {error && <p role="alert">{tr("Горячая клавиша недоступна")}</p>}
            </>
          )}
          {update && (
            <div className="update-row">
              <div>
                Squad Planner • v{update.version}
                <small>
                  {update.status === "ready"
                    ? tr("Готово к установке · {v}", { v: update.next! })
                    : update.status === "downloading"
                      ? tr("Загрузка обновления · {n}%", { n: update.percent ?? 0 })
                      : update.status === "error"
                        ? tr("Не удалось проверить обновление")
                        : update.status === "current"
                          ? tr("Последняя версия")
                          : update.status === "dev"
                            ? tr("Локальная сборка")
                            : tr("Проверка обновлений…")}
                </small>
              </div>
              {update.status === "ready" ? (
                <button onClick={() => window.overlay?.installUpdate()}>
                  {tr("Перезапустить")}
                </button>
              ) : (
                ["current", "error"].includes(update.status) && (
                  <button onClick={() => window.overlay?.checkUpdate()}>{tr("Проверить")}</button>
                )
              )}
            </div>
          )}
          <button className="primary" onClick={submit}>
            {tr("Сохранить")}
          </button>
        </section>
      </dialog>
    </>
  );
}

export function SyncStatus({ connected }: { connected: boolean }) {
  const text = connected ? tr("Планировщик подключён") : tr("Нет связи с планировщиком");
  return (
    <span className="sync-status" data-on={connected} role="status" title={text} aria-label={text}>
      <i />
      <span>{connected ? tr("На связи") : tr("Нет связи")}</span>
    </span>
  );
}

export function ObjectiveProgress({
  map,
  result,
  focusPoint,
  className,
}: {
  map: MapInfo;
  result: Solved;
  focusPoint: (id: number) => void;
  className: string;
}) {
  const steps = new Map([...result.pinned].map(([id, step]) => [step, id]));
  return (
    <div className={className}>
      {Array.from({ length: result.last }, (_, index) => {
        const step = index + 1;
        const id = steps.get(step);
        return (
          <button
            key={step}
            className={id != null ? "done" : step === result.next ? "current" : ""}
            disabled={id == null}
            title={id != null ? mapsInfo[map.id].points[id].name : String(step)}
            onClick={() => {
              if (id != null) focusPoint(id);
            }}
          >
            {step}
          </button>
        );
      })}
    </div>
  );
}

export function CompactObjectives({
  map,
  mode,
  layerName,
  result,
  candidates,
  connected,
  choose,
  hover,
  focusPoint,
  expand,
  undo,
  canUndo,
  mapView,
}: {
  map: MapInfo;
  mode: string;
  layerName: string;
  result: Solved;
  candidates: number[];
  connected: boolean;
  choose: (id: number) => void;
  hover: (id: number | null) => void;
  focusPoint: (id: number) => void;
  expand: () => void;
  undo: () => void;
  canUndo: boolean;
  mapView: ReactNode;
}) {
  return (
    <section className="compact-objectives">
      <div className="section-title compact-objectives-heading">
        <h2>
          <FlagIcon />
          <span>
            <strong>{map.name}</strong>
            <small>{layerName || mode}</small>
          </span>
        </h2>
        <SyncStatus connected={connected} />
        <button onClick={expand} title={tr("Развернуть карту")}>
          <MapIcon />
        </button>
      </div>
      <div className="compact-objectives-map">{mapView}</div>
      <div className="compact-objectives-count">
        <b>
          {tr("Выбрано точек")} · {result.pinned.size} / {result.last}
        </b>
        <button title={tr("Отменить")} disabled={!canUndo} onClick={undo}>
          <UndoIcon />
        </button>
      </div>
      <ObjectiveProgress {...{ map, result, focusPoint }} className="compact-objectives-progress" />
      <div className="compact-objectives-next">
        <strong>{tr(candidates.length ? "Следующая точка" : "Точки выбраны")}</strong>
        {!!candidates.length && <span>{candidates.length}</span>}
      </div>
      <div className="compact-objectives-candidates">
        {candidates.map((id) => {
          const point = mapsInfo[map.id].points[id];
          return (
            <button
              key={id}
              className="candidate compact-candidate"
              onClick={() => choose(id)}
              onPointerEnter={() => hover(id)}
              onPointerLeave={() => hover(null)}
              onFocus={() => hover(id)}
              onBlur={() => hover(null)}
            >
              <span
                className="crop"
                style={{
                  backgroundImage: "url(." + map.image.replace(/\.webp$/i, ".avif") + ")",
                  backgroundPosition: `${(100 * point.x) / map.width}% ${(100 * point.y) / map.height}%`,
                }}
              />
              <span>
                <strong>{point.name}</strong>
                <small>{gridRef(point.x, point.y)}</small>
              </span>
              <span className="add">+</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function Mortar({
  connected,
  plan,
  compact,
  toggle,
  focus,
  open,
}: {
  connected: boolean;
  plan?: Plan;
  compact: boolean;
  toggle: () => void;
  focus: (m: Target) => void;
  open: () => void;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!compact || !ref.current) return;
    const observer = new ResizeObserver(() =>
      window.overlay?.compact(ref.current!.scrollHeight + 2),
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [compact]);
  return (
    <section className="mortar" ref={ref}>
      <div className="section-title">
        <h2>
          <ToolIcon id="calc" />
          {tr("Миномёт")}
          {compact && <SyncStatus connected={connected} />}
        </h2>
        <button onClick={toggle} title={tr(compact ? "Развернуть карту" : "Свернуть карту")}>
          {compact ? <MapIcon /> : <span className="collapse-icon" />}
          {tr(compact ? "Карта" : "Только миномёт")}
        </button>
      </div>
      {plan?.marks.length && plan.guns.length ? (
        <>
          <div className="shot headings">
            <span>{tr("Цель")}</span>
            <span>{tr("Прицел")}</span>
            <span>{tr("Азимут")}</span>
            <span>{tr("Дальность")}</span>
          </div>
          {plan.marks.map((m) => (
            <button
              className="shot"
              key={m.id}
              title={m.name || gridRef(m.x, m.y)}
              disabled={compact}
              onClick={() => focus(m)}
              data-off={m.valid === false}
            >
              <span>
                <b style={{ color: m.valid ? m.c : undefined }}>{m.n}</b>{" "}
                {m.name || gridRef(m.x, m.y)}
              </span>
              {m.valid ? (
                <>
                  <strong style={{ color: m.c }}>{m.aim || "—"}</strong>
                  <span>{m.bearing!.toFixed(1)}°</span>
                  <span>
                    {Math.round(m.dist!)} {tr("м")}
                  </span>
                </>
              ) : (
                <span className="unreachable">{tr("Не достать")}</span>
              )}
            </button>
          ))}
        </>
      ) : (
        <div className="empty">
          <img src="./markers/default/deployables/deployable_mortars.svg" alt="" />
          <p>
            {connected
              ? tr("Добавьте орудие и цели в планировщике.")
              : tr("Откройте планировщик для синхронизации.")}
          </p>
          <button onClick={open}>{tr("Открыть планировщик")} ↗</button>
        </div>
      )}
    </section>
  );
}

export function Candidates({
  map,
  ids,
  next,
  choose,
  hover,
  compact,
  toggleCompact,
}: {
  map: MapInfo;
  ids: number[];
  next: number;
  choose: (id: number) => void;
  hover: (id: number | null) => void;
  compact: boolean;
  toggleCompact: () => void;
}) {
  return (
    <section className="candidates">
      <div className="section-title">
        <h2>
          {ids.length ? (
            <>
              <span className="step">{next}</span>
              {tr("Следующая точка")}
            </>
          ) : (
            tr("Точки выбраны")
          )}
        </h2>
        <div className="candidate-heading-actions">
          {!!ids.length && <span className="count">{ids.length}</span>}
          <button onClick={toggleCompact} title={tr(compact ? "Развернуть карту" : "Только точки")}>
            {compact ? <MapIcon /> : <span className="collapse-icon" />}
            {tr(compact ? "Карта" : "Только точки")}
          </button>
        </div>
      </div>
      {ids.map((id) => {
        const point = mapsInfo[map.id].points[id];
        return (
          <button
            key={id}
            className="candidate"
            onClick={() => choose(id)}
            onPointerEnter={() => hover(id)}
            onPointerLeave={() => hover(null)}
            onFocus={() => hover(id)}
            onBlur={() => hover(null)}
          >
            <span
              className="crop"
              style={{
                backgroundImage: "url(." + map.image + ")",
                backgroundPosition: `${(100 * point.x) / map.width}% ${(100 * point.y) / map.height}%`,
              }}
            />
            <span>
              <strong>{point.name}</strong>
              <small>{gridRef(point.x, point.y)}</small>
            </span>
            <span className="add">+</span>
          </button>
        );
      })}
    </section>
  );
}
