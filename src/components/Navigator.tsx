import { useEffect, useRef, useState } from "react";
import { CRS, divIcon, latLngBounds } from "leaflet";
import {
  ImageOverlay,
  MapContainer,
  Marker,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { fromLatLng, mapBounds, toLatLng, type Point } from "../map/coords";
import { gridRef, pointFromGrid } from "../map/grid";
import { mapSpeed, type MapInfo } from "../map/maps";
import { tileUrl, type TileInfo } from "../map/tiles";
import { inside, type EndpointIssue, type Mobility, type Route } from "../map/navigation";
import { speedLimit } from "../map/navigationProfiles";
import { fmtTime, moveInfo, moveKmh, type MoveClass } from "../speeds";
import { locale, tr } from "../i18n";
import units from "../data/units.json";
import tiles from "../data/tiles.json";
import { FlagIcon, MapIcon } from "./Icons";
import "./navigator.css";

type Props = { map: MapInfo; border?: [number, number][]; onClose: () => void };
type Vehicle = { name: string; icon: string };
type Endpoint = "start" | "finish";
const endpointLabel = { start: "Старт", finish: "Финиш" } as const;
const issueLabel = {
  water: "Вода слишком глубокая для этого профиля",
  obstacle: "Точка попала в препятствие",
} as const;
type NavigationResult = {
  route: Route | null | "missing";
  startIssue?: EndpointIssue;
  finishIssue?: EndpointIssue;
  hasDepth: boolean;
  hasObstacles: boolean;
  hasInfantryObstacles: boolean;
  hasMaterials: boolean;
  hasSdkMaterials: boolean;
  hasMappedWater: boolean;
};
const pins = {
  start: divIcon({ className: "navigator-pin start", html: "A", iconSize: [27, 27] }),
  finish: divIcon({ className: "navigator-pin finish", html: "B", iconSize: [27, 27] }),
};
const terrainLimits: Partial<Record<MoveClass, [number, number]>> = {
  inf: [0.85, 1],
  truck: [0.4, 0.55],
  logi: [0.4, 0.55],
  jeep: [0.48, 0.65],
  moto: [0.5, 0.65],
  wheel: [0.5, 0.65],
  track: [0.6, 0.75],
  tank: [0.56, 0.72],
};

const vehicleClearance: Partial<Record<MoveClass, number>> = {
  moto: 0.55,
  jeep: 1.15,
  logi: 1.4,
  truck: 1.4,
  wheel: 1.5,
  track: 1.65,
  tank: 1.85,
};

function moveClass(icon: string): MoveClass | undefined {
  if (/helo|helicopter|boat/i.test(icon)) return;
  if (/tank$/.test(icon)) return "tank";
  if (/track/.test(icon)) return "track";
  if (/truck/.test(icon)) return /logistics/.test(icon) ? "logi" : "truck";
  if (/moto/.test(icon)) return "moto";
  if (/jeep/.test(icon)) return "jeep";
  if (/apc|ifv|wheeled|mgs|antiair/.test(icon)) return "wheel";
}

function Clicks({ select }: { select: (point: Point) => void }) {
  useMapEvents({ click: (event) => select(fromLatLng(event.latlng)) });
  return null;
}

function FitMap({ width, height }: { width: number; height: number }) {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    let fitted = false;
    const observer = new ResizeObserver(() => {
      if (!container.clientWidth || !container.clientHeight) return;
      map.invalidateSize();
      if (!fitted) {
        map.fitBounds(mapBounds(width, height), { animate: false });
        fitted = true;
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [map, width, height]);
  return null;
}

function MapFocus({ points }: { points?: Point[] }) {
  const map = useMap();
  useEffect(() => {
    if (!points?.length) return;
    if (points.length === 1) {
      map.setView(toLatLng(points[0].x, points[0].y), Math.max(-2, map.getZoom()));
      return;
    }
    map.fitBounds(latLngBounds(points.map(({ x, y }) => [-y, x])), {
      padding: [35, 35],
      maxZoom: -0.5,
    });
  }, [map, points]);
  return null;
}

function PointField({
  endpoint,
  point,
  active,
  issue,
  onPick,
  onApply,
  onClear,
}: {
  endpoint: Endpoint;
  point?: Point;
  active: boolean;
  issue?: EndpointIssue;
  onPick: () => void;
  onApply: (value: string) => boolean;
  onClear: () => void;
}) {
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState(false);
  const label = tr(endpointLabel[endpoint]);
  const inputValue = draft ?? (point ? gridRef(point.x, point.y) : "");
  const apply = () => {
    if (!inputValue.trim()) return;
    const accepted = onApply(inputValue);
    setError(!accepted);
    if (accepted) setDraft(undefined);
  };
  return (
    <div className="navigator-point" data-active={active}>
      <button
        type="button"
        className={`navigator-point-pin ${endpoint}`}
        onClick={onPick}
        aria-label={`${tr("Выбрать точку на карте")} · ${label}`}
        aria-pressed={active}
      >
        {endpoint === "start" ? "A" : "B"}
      </button>
      <label>
        <span>{label}</span>
        <input
          value={inputValue}
          placeholder="E7-7-6"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={error || !!issue}
          aria-describedby={error ? `navigator-${endpoint}-error` : undefined}
          onChange={(event) => {
            setDraft(event.target.value);
            setError(false);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            apply();
          }}
        />
        {error && (
          <span id={`navigator-${endpoint}-error`} className="navigator-field-error">
            {tr("Введите координаты внутри игровой зоны")}
          </span>
        )}
      </label>
      {draft !== undefined && draft.trim() ? (
        <button
          type="button"
          onClick={apply}
          aria-label={tr("Применить координаты")}
          title={tr("Применить координаты")}
        >
          ↵
        </button>
      ) : point ? (
        <button
          type="button"
          aria-label={`${tr("Убрать точку")} · ${label}`}
          onClick={() => {
            setDraft(undefined);
            setError(false);
            onClear();
          }}
        >
          ×
        </button>
      ) : null}
    </div>
  );
}

export default function Navigator({ map, border, onClose }: Props) {
  const box = useRef<HTMLDialogElement>(null);
  const [vehicles] = useState(() => {
    const catalog = new Map<string, MoveClass>();
    const visit = (item: unknown) => {
      if (!item || typeof item !== "object") return;
      const { name, icon } = item as Partial<Vehicle>;
      if (typeof name === "string" && typeof icon === "string") {
        const move = moveClass(icon);
        if (move) catalog.set(name, move);
      }
      Object.values(item).forEach(visit);
    };
    visit(units);
    return [...catalog].sort(([a], [b]) => a.localeCompare(b, locale));
  });
  const [vehicle, setVehicle] = useState("");
  const [start, setStart] = useState<Point>();
  const [finish, setFinish] = useState<Point>();
  const [editing, setEditing] = useState<Endpoint | null>("start");
  const [focus, setFocus] = useState<Point[]>();
  const [resetKey, setResetKey] = useState(0);
  const [vehicleQuery, setVehicleQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [invalid, setInvalid] = useState(false);
  const [result, setResult] = useState<
    NavigationResult & {
      start: Point;
      finish: Point;
      vehicle: string;
    }
  >();
  const { width, height, id } = map;
  const bounds = mapBounds(width, height);
  const tile = (tiles as Record<string, TileInfo>)[id];
  const currentResult =
    result?.start === start && result?.finish === finish && result?.vehicle === vehicle
      ? result
      : undefined;
  const route = currentResult?.route;

  useEffect(() => {
    box.current?.showModal();
  }, []);

  useEffect(() => {
    if (!start || !finish) return;
    const worker = new Worker(new URL("../map/navigation.worker.ts", import.meta.url), {
      type: "module",
    });
    const move = vehicles.find(([name]) => name === vehicle)?.[1] ?? "inf";
    const [uphill, downhill] = terrainLimits[move] ?? [0.4, 0.55];
    const limit = speedLimit(vehicle);
    const kmh = moveKmh(move, mapSpeed(id));
    const mobility: Mobility = {
      kmh: limit ? Math.min(kmh * 1.15, limit * 0.7 * mapSpeed(id)) : kmh,
      start: moveInfo(move).start,
      uphill,
      downhill,
      offRoad: move === "inf" ? 0.9 : move === "track" || move === "tank" ? 0.78 : 0.62,
      clearance: vehicleClearance[move],
      runningGear: move === "inf" ? 2 : move === "track" || move === "tank" ? 1 : 0,
      fordingDepth:
        move === "moto"
          ? 0.25
          : move === "inf"
            ? 0.65
            : move === "tank" || move === "track"
              ? 0.85
              : 0.55,
    };
    worker.onmessage = ({ data }: MessageEvent<NavigationResult>) =>
      setResult({ start, finish, vehicle, ...data });
    worker.onerror = () =>
      setResult({
        start,
        finish,
        vehicle,
        route: "missing",
        hasDepth: false,
        hasObstacles: false,
        hasInfantryObstacles: false,
        hasMaterials: false,
        hasSdkMaterials: false,
        hasMappedWater: false,
      });
    worker.postMessage({ id, args: [width, height, border ?? [], mobility, start, finish] });
    return () => worker.terminate();
  }, [start, finish, vehicle, vehicles, id, width, height, border, attempt]);

  function place(endpoint: Endpoint, point: Point, fromGrid = false) {
    const { x, y } = point;
    const valid = x >= 0 && y >= 0 && x <= width && y <= height && inside(point, border ?? []);
    setInvalid(!valid);
    if (!valid) return false;
    if (endpoint === "start") setStart(point);
    else setFinish(point);
    setEditing(
      endpoint === "start" && !finish ? "finish" : endpoint === "finish" && !start ? "start" : null,
    );
    if (fromGrid) {
      const other = endpoint === "start" ? finish : start;
      setFocus(other ? [point, other] : [point]);
    }
    return true;
  }

  const select = (point: Point) => {
    if (editing) place(editing, point);
  };

  const clear = (endpoint: Endpoint) => {
    if (endpoint === "start") setStart(undefined);
    else setFinish(undefined);
    setEditing(endpoint);
    setInvalid(false);
  };

  const startIssue = currentResult?.startIssue;
  const finishIssue = currentResult?.finishIssue;
  const status = invalid
    ? "Выбери точку внутри игровой зоны"
    : !start
      ? "Поставь точку старта"
      : !finish
        ? "Поставь точку финиша"
        : route === undefined
          ? "Прокладываем маршрут…"
          : route === "missing"
            ? "Не удалось загрузить данные для маршрута"
            : route === null && !startIssue && !finishIssue
              ? "Проходимый маршрут не найден"
              : editing === "start"
                ? "Поставь точку старта"
                : editing === "finish"
                  ? "Поставь точку финиша"
                  : "";

  return (
    <dialog
      className="navigator"
      ref={box}
      onClose={onClose}
      onKeyDown={(e) => e.stopPropagation()}
      aria-label={tr("Навигатор")}
    >
      <header>
        <h2>
          <FlagIcon /> {tr("Навигатор")} <small>{map.name}</small>
        </h2>
        <button type="button" aria-label={tr("Закрыть")} onClick={() => box.current?.close()}>
          ×
        </button>
      </header>
      <div className="navigator-body" data-picking={!!editing}>
        <aside className="navigator-controls">
          <div className="navigator-endpoints">
            {(["start", "finish"] as const).map((endpoint) => {
              const point = endpoint === "start" ? start : finish;
              return (
                <PointField
                  key={`${endpoint}-${resetKey}-${point?.x}-${point?.y}`}
                  endpoint={endpoint}
                  point={point}
                  active={editing === endpoint}
                  issue={endpoint === "start" ? startIssue : finishIssue}
                  onPick={() => {
                    setEditing(endpoint);
                    setInvalid(false);
                  }}
                  onApply={(value) => {
                    const point = pointFromGrid(value);
                    if (!point) return false;
                    return place(endpoint, point, true);
                  }}
                  onClear={() => clear(endpoint)}
                />
              );
            })}
            <button
              type="button"
              className="navigator-swap"
              disabled={!start || !finish}
              title={tr("Поменять старт и финиш")}
              aria-label={tr("Поменять старт и финиш")}
              onClick={() => {
                setStart(finish);
                setFinish(start);
                setEditing(null);
                setInvalid(false);
                setResetKey((key) => key + 1);
              }}
            >
              ⇅
            </button>
          </div>
          <div className="navigator-profile">
            <label htmlFor="navigator-vehicle">{tr("Профиль движения")}</label>
            <input
              type="search"
              value={vehicleQuery}
              onChange={(e) => setVehicleQuery(e.target.value)}
              placeholder={tr("Найти технику")}
              aria-label={tr("Найти технику")}
            />
            <select
              id="navigator-vehicle"
              value={vehicle}
              onChange={(e) => setVehicle(e.target.value)}
            >
              <option value="">{tr("Пехота")}</option>
              {vehicles
                .filter(
                  ([name]) =>
                    name === vehicle ||
                    name
                      .toLocaleLowerCase(locale)
                      .includes(vehicleQuery.trim().toLocaleLowerCase(locale)),
                )
                .map(([name]) => (
                  <option key={name}>{name}</option>
                ))}
            </select>
          </div>
          <span className="navigator-status" role="status">
            {status && tr(status)}
            {startIssue && (
              <span>
                {tr("Старт")} · {tr(issueLabel[startIssue])}
              </span>
            )}
            {finishIssue && (
              <span>
                {tr("Финиш")} · {tr(issueLabel[finishIssue])}
              </span>
            )}
          </span>
          {route === "missing" && (
            <button
              type="button"
              onClick={() => {
                setResult(undefined);
                setAttempt((value) => value + 1);
              }}
            >
              {tr("Повторить")}
            </button>
          )}
          {route && route !== "missing" && (
            <div className="navigator-summary">
              <strong>≈ {fmtTime(route.seconds)}</strong>
              <span>
                {Math.round(route.metres).toLocaleString(locale)} {tr("м")}
              </span>
            </div>
          )}
          <div className="navigator-actions">
            <button
              type="button"
              disabled={!start || !finish}
              onClick={() => {
                if (start && finish)
                  setFocus(route && route !== "missing" ? [...route.points] : [start, finish]);
              }}
            >
              <MapIcon /> {tr("Показать маршрут")}
            </button>
            <button
              type="button"
              disabled={!start && !finish}
              onClick={() => {
                clear("finish");
                clear("start");
                setResetKey((key) => key + 1);
              }}
            >
              {tr("Сбросить")}
            </button>
          </div>
        </aside>
        <MapContainer
          crs={CRS.Simple}
          bounds={bounds}
          maxBounds={bounds}
          minZoom={-6}
          maxZoom={2}
          zoomSnap={0.25}
          zoomDelta={0.5}
          attributionControl={false}
          doubleClickZoom={false}
        >
          {tile ? (
            <TileLayer
              url={tileUrl(id, tile)}
              bounds={bounds}
              noWrap
              zoomOffset={4}
              minZoom={-6}
              maxZoom={2}
              minNativeZoom={tile.minZ}
              maxNativeZoom={tile.maxZ}
            />
          ) : (
            <ImageOverlay url={map.image} bounds={bounds} />
          )}
          <FitMap width={width} height={height} />
          <MapFocus points={focus} />
          <Clicks select={select} />
          {border && border.length >= 3 && (
            <Polyline
              positions={[...border, border[0]].map(([x, y]) => toLatLng(x, y))}
              interactive={false}
              pathOptions={{ color: "#ed765c", weight: 1.5, dashArray: "5 4" }}
            />
          )}
          {route && route !== "missing" && (
            <>
              <Polyline
                positions={route.points.map(({ x, y }) => toLatLng(x, y))}
                interactive={false}
                smoothFactor={0}
                pathOptions={{ color: "#231a10", opacity: 0.9, weight: 8 }}
              />
              <Polyline
                positions={route.points.map(({ x, y }) => toLatLng(x, y))}
                interactive={false}
                smoothFactor={0}
                pathOptions={{ color: "#ffd250", weight: 4 }}
              />
            </>
          )}
          {(["start", "finish"] as const).map((endpoint) => {
            const point = endpoint === "start" ? start : finish;
            return (
              point && (
                <Marker
                  key={endpoint}
                  position={toLatLng(point.x, point.y)}
                  icon={pins[endpoint]}
                  title={tr(endpointLabel[endpoint])}
                  draggable
                  eventHandlers={{
                    dragend: (event) => {
                      if (!place(endpoint, fromLatLng(event.target.getLatLng())))
                        event.target.setLatLng(toLatLng(point.x, point.y));
                    },
                  }}
                >
                  <Tooltip direction="top" offset={[0, -12]}>
                    {tr(endpointLabel[endpoint])} · {gridRef(point.x, point.y)}
                  </Tooltip>
                </Marker>
              )
            );
          })}
        </MapContainer>
      </div>
      <footer>
        <details>
          <summary>{tr("Данные маршрута")}</summary>
          {tr(
            id === "albasrah" && currentResult?.hasDepth
              ? "Глубина основного русла рассчитана по рельефу SDK. Дополнительные каналы и переправы размечены по карте."
              : currentResult?.hasDepth
                ? "Глубина рассчитана по рельефу SDK. Предел брода оценён по классу движения. Мосты и типы покрытия могут отличаться от игры."
                : id === "albasrah"
                  ? "По карте размечены основное русло, каналы, мосты и основные дороги."
                  : currentResult?.hasMappedWater
                    ? "Реки и известные переправы размечены по карте. Глубина бродов неизвестна."
                    : "Предварительная оценка по рельефу.",
          )}{" "}
          {route !== undefined &&
            currentResult?.hasMaterials &&
            tr(
              currentResult.hasSdkMaterials
                ? "Учитываются покрытия из SDK. Скорость и сцепление оценочные."
                : "Типы покрытия определены по карте. Скорость и сцепление оценочные.",
            )}{" "}
          {route !== undefined &&
            tr(
              currentResult?.hasObstacles
                ? "Учтены контуры статических препятствий из SDK и примерная ширина техники."
                : currentResult?.hasInfantryObstacles
                  ? "Для пехоты учтены здания. Возможность перелезть ограду оценочная."
                  : "Коллизии объектов не учтены.",
            )}{" "}
          {tr(
            speedLimit(vehicle)
              ? "Оценка скорости ограничена параметрами машины из SDK."
              : "Скорость оценена по классу движения.",
          )}
        </details>
      </footer>
    </dialog>
  );
}
