import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { divIcon, latLngBounds } from "leaflet";
import { Marker, Polyline, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { fromLatLng, toLatLng, type Point } from "../map/coords";
import { gridRef, pointFromGrid } from "../map/grid";
import { mapSpeed, type MapInfo } from "../map/maps";
import { inside, type EndpointIssue, type Mobility, type Route } from "../map/navigation";
import { speedLimit } from "../map/navigationProfiles";
import { fmtTime, moveInfo, moveKmh, type MoveClass } from "../speeds";
import { locale, tr } from "../i18n";
import { deckOf, factionName, UNITS, vehIcon, type Teams } from "../units";
import { iconUrl } from "../objects";
import { isUnitAllowedOnLayer } from "../layerFactions";
import { FlagIcon, MapIcon } from "./Icons";
import "./navigator.css";

type Props = {
  map: MapInfo;
  border?: [number, number][];
  panel: HTMLElement;
  teams: Teams;
  us: 0 | 1;
};
type Vehicle = { name: string; icon: string; move: MoveClass };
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
  start: divIcon({
    className: "navigator-pin nav-interactive start",
    html: "A",
    iconSize: [27, 27],
  }),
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

function MapFocus({ points, panel }: { points?: Point[]; panel: HTMLElement }) {
  const map = useMap();
  useEffect(() => {
    if (!points?.length) return;
    if (points.length === 1) {
      map.setView(toLatLng(points[0].x, points[0].y), Math.max(-2, map.getZoom()));
      return;
    }
    const mapRect = map.getContainer().getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    const compact = mapRect.width <= 650;
    map.fitBounds(latLngBounds(points.map(({ x, y }) => [-y, x])), {
      paddingTopLeft: [35, compact ? Math.ceil(panelRect.bottom - mapRect.top) + 35 : 35],
      paddingBottomRight: [compact ? 35 : Math.ceil(mapRect.right - panelRect.left) + 15, 75],
      maxZoom: -0.5,
    });
  }, [map, points, panel]);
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

const vehicleList = (entries: { name: string; icon?: string; n: number }[]) => {
  const list = new Map<string, Vehicle>();
  for (const entry of entries) {
    const icon = vehIcon(entry);
    const move = moveClass(icon);
    if (move) list.set(entry.name, { name: entry.name, icon, move });
  }
  return [...list.values()].sort((a, b) => a.name.localeCompare(b.name, locale));
};

const catalog = vehicleList(
  UNITS.flatMap((unit) => [...unit.vehicles, ...(unit.def?.vehicles ?? [])]),
);

function useRoute(
  map: MapInfo,
  border: Props["border"],
  start: Point | undefined,
  finish: Point | undefined,
  vehicle: string | undefined,
  attempt: number,
) {
  const { width, height, id } = map;
  const [result, setResult] = useState<
    NavigationResult & { start: Point; finish: Point; vehicle: string; attempt: number }
  >();
  useEffect(() => {
    if (!start || !finish || vehicle === undefined) return;
    const worker = new Worker(new URL("../map/navigation.worker.ts", import.meta.url), {
      type: "module",
    });
    const move = catalog.find(({ name }) => name === vehicle)?.move ?? "inf";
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
      setResult({ start, finish, vehicle, attempt, ...data });
    worker.onerror = () =>
      setResult({
        start,
        finish,
        vehicle,
        attempt,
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
  }, [start, finish, vehicle, id, width, height, border, attempt]);
  return result?.attempt === attempt ? result : undefined;
}

export default function Navigator({ map, border, panel, teams, us }: Props) {
  const [collapsed, setCollapsed] = useState(false);
  const [selectedScope, setScope] = useState<"all" | keyof Teams>("all");
  const [comparisonVehicle, setComparison] = useState<string>();
  const sides = useMemo(() => {
    const list = (side: keyof Teams) => {
      const team = teams[side];
      const deck = deckOf(team, side, us);
      if (deck) return vehicleList(deck.vehicles);
      if (team.type || !team.faction || !team.layer) return [];
      return vehicleList(
        UNITS.filter(
          (unit) =>
            unit.faction === team.faction &&
            isUnitAllowedOnLayer(team.layer!, side, unit.faction, unit.type, unit.id, us),
        ).flatMap((unit) => deckOf({ ...team, type: unit.type }, side, us)?.vehicles ?? []),
      );
    };
    return { blue: list("blue"), red: list("red") };
  }, [teams, us]);
  const scope = selectedScope !== "all" && !sides[selectedScope].length ? "all" : selectedScope;
  const vehicles = scope === "all" ? catalog : sides[scope];
  const [selectedVehicle, setVehicle] = useState("");
  const vehicle =
    selectedVehicle && !vehicles.some(({ name }) => name === selectedVehicle)
      ? (vehicles[0]?.name ?? "")
      : selectedVehicle;
  const comparison = comparisonVehicle === vehicle ? undefined : comparisonVehicle;
  const [start, setStart] = useState<Point>();
  const [finish, setFinish] = useState<Point>();
  const [editing, setEditing] = useState<Endpoint | null>("start");
  const [focus, setFocus] = useState<Point[]>();
  const [resetKey, setResetKey] = useState(0);
  const [vehicleQuery, setVehicleQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [invalid, setInvalid] = useState(false);
  const result = useRoute(map, border, start, finish, vehicle, attempt);
  const compared = useRoute(map, border, start, finish, comparison, attempt);
  const currentResult =
    result?.start === start && result?.finish === finish && result?.vehicle === vehicle
      ? result
      : undefined;
  const route = currentResult?.route;
  const comparedRoute =
    compared?.start === start && compared?.finish === finish && compared?.vehicle === comparison
      ? compared?.route
      : undefined;
  const currentVehicle = catalog.find(({ name }) => name === vehicle);
  const factionVehicles = new Set([...sides.blue, ...sides.red].map(({ name }) => name));
  const difference =
    route && route !== "missing" && comparedRoute && comparedRoute !== "missing"
      ? Math.round(comparedRoute.seconds) - Math.round(route.seconds)
      : undefined;

  function place(endpoint: Endpoint, point: Point, fromGrid = false) {
    const { x, y } = point;
    const { width, height } = map;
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
    <>
      {createPortal(
        <section className="navigator" aria-label={tr("Навигатор")}>
          <header>
            <h2>
              <FlagIcon /> {tr("Навигатор")}
            </h2>
            <button
              type="button"
              aria-expanded={!collapsed}
              onClick={() => setCollapsed(!collapsed)}
            >
              {tr(collapsed ? "Развернуть" : "Свернуть")}
            </button>
          </header>
          {!collapsed && (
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
              <div className="navigator-factions" role="group" aria-label={tr("Фракции")}>
                {(["all", "blue", "red"] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    aria-pressed={scope === side}
                    disabled={side !== "all" && !sides[side].length}
                    title={side === "all" ? undefined : factionName(teams[side].faction)}
                    onClick={() => {
                      setScope(side);
                      setVehicleQuery("");
                      if (side !== "all" && !sides[side].some(({ name }) => name === vehicle))
                        setVehicle(sides[side][0]?.name ?? "");
                    }}
                  >
                    {side === "all"
                      ? tr("Вся техника")
                      : teams[side].faction || tr(side === "blue" ? "Свои" : "Противник")}
                  </button>
                ))}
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
                      ({ name }) =>
                        name === vehicle ||
                        name
                          .toLocaleLowerCase(locale)
                          .includes(vehicleQuery.trim().toLocaleLowerCase(locale)),
                    )
                    .map(({ name }) => (
                      <option key={name}>{name}</option>
                    ))}
                </select>
              </div>
              <label>
                {tr("Сравнить время")}
                <select
                  value={comparison ?? ""}
                  onChange={(e) => setComparison(e.target.value || undefined)}
                >
                  <option value="">{tr("Выбрать вторую машину")}</option>
                  {(["blue", "red"] as const)
                    .filter((side) => sides[side].some(({ name }) => name !== vehicle))
                    .map((side) => (
                      <optgroup key={side} label={factionName(teams[side].faction)}>
                        {sides[side]
                          .filter(
                            ({ name }) =>
                              name !== vehicle &&
                              (side === "blue" || !sides.blue.some((entry) => entry.name === name)),
                          )
                          .map(({ name }) => (
                            <option key={name}>{name}</option>
                          ))}
                      </optgroup>
                    ))}
                  <optgroup label={tr("Вся техника")}>
                    {catalog
                      .filter(({ name }) => name !== vehicle && !factionVehicles.has(name))
                      .map(({ name }) => (
                        <option key={name}>{name}</option>
                      ))}
                  </optgroup>
                </select>
              </label>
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
              {(route === "missing" || comparedRoute === "missing") && (
                <button
                  type="button"
                  onClick={() => {
                    setAttempt((value) => value + 1);
                  }}
                >
                  {tr("Повторить")}
                </button>
              )}
              {route && route !== "missing" && (
                <div className="navigator-summary">
                  <span className="navigator-vehicle">
                    {currentVehicle && (
                      <img
                        src={iconUrl(currentVehicle.icon, scope === "red" ? "red" : "blue")}
                        alt=""
                      />
                    )}
                    {vehicle || tr("Пехота")}
                  </span>
                  <strong>≈ {fmtTime(route.seconds)}</strong>
                  <span>
                    {Math.round(route.metres).toLocaleString(locale)} {tr("м")}
                  </span>
                </div>
              )}
              {comparison && start && finish && (
                <div className="navigator-summary navigator-comparison" aria-live="polite">
                  <span className="navigator-vehicle">{comparison}</span>
                  {comparedRoute ? (
                    comparedRoute === "missing" ? (
                      tr("Не удалось загрузить данные для маршрута")
                    ) : (
                      <>
                        <strong>≈ {fmtTime(comparedRoute.seconds)}</strong>
                        <span>
                          {Math.round(comparedRoute.metres).toLocaleString(locale)} {tr("м")}
                        </span>
                      </>
                    )
                  ) : (
                    tr(
                      comparedRoute === null
                        ? "Проходимый маршрут не найден"
                        : "Прокладываем маршрут…",
                    )
                  )}
                  {difference !== undefined && difference !== 0 && (
                    <small className="navigator-time-delta">
                      {difference > 0 ? "+" : "−"}
                      {fmtTime(Math.abs(difference))}
                    </small>
                  )}
                </div>
              )}
              <div className="navigator-actions">
                <button
                  type="button"
                  disabled={!start || !finish}
                  onClick={() => {
                    if (start && finish)
                      setFocus([
                        ...(route && route !== "missing" ? route.points : [start, finish]),
                        ...(comparedRoute && comparedRoute !== "missing"
                          ? comparedRoute.points
                          : []),
                      ]);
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
          )}
          {collapsed && (route || comparedRoute) && (
            <div className="navigator-compact-times">
              {route && route !== "missing" && (
                <span>
                  {vehicle || tr("Пехота")} · {fmtTime(route.seconds)}
                </span>
              )}
              {comparedRoute && comparedRoute !== "missing" && (
                <span>
                  {comparison} · {fmtTime(comparedRoute.seconds)}
                </span>
              )}
            </div>
          )}
        </section>,
        panel,
      )}
      <MapFocus points={focus} panel={panel} />
      <Clicks select={select} />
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
      {comparedRoute && comparedRoute !== "missing" && (
        <Polyline
          positions={comparedRoute.points.map(({ x, y }) => toLatLng(x, y))}
          interactive={false}
          smoothFactor={0}
          pathOptions={{ color: "#78cde9", weight: 3, dashArray: "7 7" }}
        />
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
              <Tooltip className="nav-interactive" direction="top" offset={[0, -12]}>
                {tr(endpointLabel[endpoint])} · {gridRef(point.x, point.y)}
              </Tooltip>
            </Marker>
          )
        );
      })}
    </>
  );
}
