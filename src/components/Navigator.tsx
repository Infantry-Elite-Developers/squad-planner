import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  divIcon,
  icon,
  latLngBounds,
  svg,
  type Renderer,
  type Marker as LeafletMarker,
} from "leaflet";
import { Marker, Polyline, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { fromLatLng, toLatLng, type Point } from "../map/coords";
import { gridRef, pointFromGrid } from "../map/grid";
import { mapSpeed, type MapInfo } from "../map/maps";
import {
  inside,
  routePosition,
  type EndpointIssue,
  type Mobility,
  type Route,
} from "../map/navigation";
import { vehiclePace } from "../map/navigationProfiles";
import { accelSec, fmtTime, moveKmh, type MoveClass } from "../speeds";
import { locale, tr } from "../i18n";
import { deckOf, factionName, UNITS, vehIcon, type Teams } from "../units";
import { iconUrl } from "../objects";
import { isUnitAllowedOnLayer } from "../layerFactions";
import { FlagIcon, MapIcon, PlusIcon } from "./Icons";
import RoutePlayer from "./RoutePlayer";
import "./navigator.css";

type Props = {
  map: MapInfo;
  border?: [number, number][];
  panel: HTMLElement;
  teams: Teams;
  us: 0 | 1;
  mains?: [number, number][];
};
type Vehicle = { name: string; icon: string; move: MoveClass };
type Trip = { id: string; name: string; side?: keyof Teams };
type TripOutput = {
  start: Point;
  finish: Point;
  attempt: number;
  route: NavigationResult["route"];
  alternatives?: Route[];
  startIssue?: EndpointIssue;
  finishIssue?: EndpointIssue;
};
const tripColors = ["#78cde9", "#f19888", "#b8a3ff", "#a9da86", "#f0b5df"];
type Endpoint = "start" | "finish";
const endpointLabel = { start: "Старт", finish: "Финиш" } as const;
const issueLabel = {
  water: "Вода слишком глубокая для этого профиля",
  obstacle: "Точка попала в препятствие",
  land: "Для лодки выберите точку на воде",
} as const;
type NavigationResult = {
  route: Route | null | "missing";
  alternatives?: Route[];
  startIssue?: EndpointIssue;
  finishIssue?: EndpointIssue;
  hasDepth: boolean;
  hasObstacles: boolean;
  hasInfantryObstacles: boolean;
  hasMaterials: boolean;
  hasSdkMaterials: boolean;
  hasMappedWater: boolean;
};
const endpoints = ["start", "finish"] as const;
const endpointGlyph = {
  start:
    '<circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2" fill="currentColor"/>',
  finish:
    '<path d="M6 20V5m0 1c4-4 8 3 12-1v9c-4 4-8-3-12 1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
};
const pins = Object.fromEntries(
  endpoints.map((endpoint) => [
    endpoint,
    divIcon({
      className: `navigator-pin nav-interactive ${endpoint}`,
      html: '<span aria-hidden="true"></span>',
      iconSize: [32, 32],
      iconAnchor: [16, 16],
      tooltipAnchor: [0, -9],
    }),
  ]),
);

function EndpointGlyph({ endpoint }: { endpoint: Endpoint }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: endpointGlyph[endpoint] }}
    />
  );
}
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
  if (/helo|helicopter/i.test(icon)) return "heli";
  if (/boat/i.test(icon)) return "boat";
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
        <EndpointGlyph endpoint={endpoint} />
      </button>
      <label>
        <span>{label}</span>
        <input
          value={inputValue}
          placeholder={tr("Координаты")}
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

type VehicleOption = { id: string; label: string; icon: string; side?: keyof Teams };
type VehicleGroup = { label: string; options: VehicleOption[] };

function VehicleBadge({ icon, side }: Pick<VehicleOption, "icon" | "side">) {
  return <img className="navigator-vehicle-badge" src={iconUrl(icon, side ?? "blue")} alt="" />;
}

function VehiclePicker({
  label,
  groups,
  current,
  filters,
  onChoose,
}: {
  label: string;
  groups: VehicleGroup[];
  current?: VehicleOption;
  filters?: ReactNode;
  onChoose: (id: string) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const visibleGroups = groups
    .map((group) => ({
      ...group,
      options: group.options.filter((option) =>
        option.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
      ),
    }))
    .filter((group) => group.options.length);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) list.current?.querySelector("input")?.focus({ preventScroll: true });
  }, [open]);
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  return (
    <div
      className="navigator-picker"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
    >
      {current && <span className="navigator-picker-caption">{label}</span>}
      <button
        ref={trigger}
        type="button"
        className="navigator-picker-trigger"
        aria-label={current ? label + ": " + current.label : label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        disabled={!groups.some(({ options }) => options.length)}
        onClick={() => {
          setQuery("");
          setOpen(!open);
        }}
      >
        {current ? <VehicleBadge {...current} /> : <PlusIcon />}
        <span>{current?.label ?? label}</span>
        <span className="navigator-picker-chevron" aria-hidden="true" />
      </button>
      {open && (
        <div
          id={id}
          ref={list}
          className="navigator-picker-menu"
          aria-label={label}
          onKeyDown={(event) => {
            if (
              !["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End"].includes(
                event.key,
              )
            )
              return;
            const searching = event.target instanceof HTMLInputElement;
            if (searching && event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
            const buttons = Array.from(
              event.currentTarget.querySelectorAll<HTMLButtonElement>(
                ".navigator-picker-group button",
              ),
            );
            const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
            const step =
              event.key === "ArrowDown"
                ? 2
                : event.key === "ArrowUp"
                  ? -2
                  : event.key === "ArrowRight"
                    ? 1
                    : -1;
            const next =
              event.key === "Home"
                ? 0
                : event.key === "End"
                  ? buttons.length - 1
                  : index < 0
                    ? 0
                    : Math.max(0, Math.min(index + step, buttons.length - 1));
            event.preventDefault();
            buttons[next]?.focus();
          }}
        >
          {filters}
          <input
            type="search"
            value={query}
            aria-label={tr("Поиск техники")}
            placeholder={tr("Поиск техники")}
            onChange={(event) => setQuery(event.target.value)}
          />
          {!visibleGroups.length && <span role="status">{tr("Техника не найдена")}</span>}
          {visibleGroups.map(({ label: group, options }) => (
            <div className="navigator-picker-group" key={group} role="group" aria-label={group}>
              <span>{group}</span>
              <div>
                {options.map((option) => (
                  <button
                    type="button"
                    key={option.id}
                    title={option.label}
                    aria-pressed={current ? current.id === option.id : undefined}
                    onClick={() => {
                      onChoose(option.id);
                      close();
                    }}
                  >
                    <VehicleBadge {...option} />
                    <strong>{option.label}</strong>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function useRoute(
  map: MapInfo,
  border: Props["border"],
  start: Point | undefined,
  finish: Point | undefined,
  vehicle: string | undefined,
  attempt: number,
  fromBase = false,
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
    const mobility: Mobility = {
      ...vehiclePace(vehicle, moveKmh(move, mapSpeed(id)), accelSec(move)),
      mode: move === "heli" ? "air" : move === "boat" ? "water" : undefined,
      start: 0,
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
    worker.onmessage = ({ data }: MessageEvent<NavigationResult | { alternatives: Route[] }>) => {
      if ("route" in data) setResult({ start, finish, vehicle, attempt, ...data });
      else
        setResult((previous) =>
          previous?.start === start &&
          previous.finish === finish &&
          previous.vehicle === vehicle &&
          previous.attempt === attempt
            ? { ...previous, alternatives: data.alternatives }
            : previous,
        );
    };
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
    worker.postMessage({
      id,
      fromBase,
      args: [width, height, border ?? [], mobility, start, finish],
    });
    return () => worker.terminate();
  }, [start, finish, vehicle, id, width, height, border, attempt, fromBase]);
  return result?.attempt === attempt ? result : undefined;
}

const baseIcon = divIcon({
  className: "navigator-base-anchor nav-interactive",
  iconSize: [0, 0],
  iconAnchor: [0, 0],
});

function BaseRoster({
  point,
  side,
  faction,
  vehicles,
  selected,
  onChoose,
}: {
  point: [number, number];
  side: keyof Teams;
  faction: string;
  vehicles: Vehicle[];
  selected?: string;
  onChoose: (name: string) => void;
}) {
  const [element, setElement] = useState<HTMLElement>();
  const [placement, setPlacement] = useState<"above" | "beside" | "before">("above");
  const map = useMap();
  useEffect(() => {
    const update = () => {
      const position = map.latLngToContainerPoint(toLatLng(...point));
      const size = map.getSize();
      if (position.y >= 160 && position.x >= 90 && position.x <= size.x - 90) {
        setPlacement("above");
      } else {
        setPlacement(position.x <= size.x / 2 ? "beside" : "before");
      }
    };
    update();
    map.on("moveend zoomend resize", update);
    return () => {
      map.off("moveend zoomend resize", update);
    };
  }, [map, point]);
  const attach = useCallback((marker: LeafletMarker | null) => {
    setElement(marker?.getElement());
  }, []);
  return (
    <Marker
      ref={attach}
      eventHandlers={{ add: (event) => attach(event.target) }}
      position={toLatLng(...point)}
      icon={baseIcon}
      interactive={false}
      keyboard={false}
      zIndexOffset={800}
    >
      {element &&
        createPortal(
          <div
            className="navigator-base-card"
            data-side={side}
            data-placement={placement}
            onClick={(event) => event.stopPropagation()}
            onMouseDown={(event) => event.stopPropagation()}
            onTouchStart={(event) => event.stopPropagation()}
            onDoubleClick={(event) => event.stopPropagation()}
            onWheel={(event) => event.stopPropagation()}
          >
            <strong title={factionName(faction)}>
              <img src={"/factions/" + encodeURIComponent(faction) + ".webp"} alt="" />
              {faction}
            </strong>
            <div className="navigator-base-vehicles">
              {vehicles.map(({ name, icon }) => (
                <button
                  key={name}
                  type="button"
                  title={name}
                  aria-label={name}
                  aria-pressed={selected === side + ":" + name}
                  onClick={() => onChoose(name)}
                >
                  <VehicleBadge icon={icon} side={side} />
                </button>
              ))}
            </div>
          </div>,
          element,
        )}
    </Marker>
  );
}

function RouteChoices({
  routes,
  selected,
  onChoose,
}: {
  routes: Route[];
  selected: number;
  onChoose: (index: number) => void;
}) {
  if (routes.length < 2) return null;
  return (
    <div className="navigator-route-choices" role="group" aria-label={tr("Варианты маршрута")}>
      {routes.map(({ seconds, metres }, index) => (
        <button
          key={index}
          type="button"
          aria-pressed={index === selected}
          onClick={() => onChoose(index)}
        >
          <span>
            {tr(index === 0 ? "Быстрый маршрут" : "Маршрут")} {index > 0 && index + 1}
          </span>
          <strong>≈ {fmtTime(seconds)}</strong>
          <small>
            {Math.round(metres).toLocaleString(locale)} {tr("м")}
          </small>
        </button>
      ))}
    </div>
  );
}

function RoutePreviews({
  routes,
  selected,
  renderer,
  color = "#ffd250",
  offset = 0,
  onChoose,
}: {
  color?: string;
  offset?: number;
  routes: Route[];
  selected: number;
  renderer: Renderer;
  onChoose: (index: number) => void;
}) {
  return routes.map((path, index) => {
    const active = index === selected;
    const fraction = (active ? 0.44 : index === 0 ? 0.24 : index === 1 ? 0.61 : 0.77) + offset;
    const point = routePosition(path, path.seconds * fraction);
    const choose = () => onChoose(index);
    const positions = path.points.map(({ x, y }) => toLatLng(x, y));
    const time = fmtTime(path.seconds);
    const label = index ? tr("Маршрут") + " " + (index + 1) : tr("Быстрый маршрут");
    const timeIcon = divIcon({
      className: "navigator-route-badge nav-interactive",
      iconSize: [0, 0],
      iconAnchor: [0, 0],
      html: '<span style="color:' + (active ? color : "#d5cec2") + '">≈ ' + time + "</span>",
    });
    return (
      <Fragment key={index}>
        {!active && (
          <>
            <Polyline
              positions={positions}
              renderer={renderer}
              smoothFactor={0}
              bubblingMouseEvents={false}
              className="navigator-route-hit nav-interactive"
              pathOptions={{ opacity: 0, weight: 14 }}
              eventHandlers={{ click: choose }}
            />
            <Polyline
              positions={positions}
              renderer={renderer}
              interactive={false}
              smoothFactor={0}
              className="navigator-alternative-path"
              pathOptions={{ color: "#b1a99c", opacity: 0.72, weight: 3, dashArray: "5 7" }}
            />
          </>
        )}
        {path.metres > 0 && (
          <Marker
            key={String(active)}
            position={toLatLng(point.x, point.y)}
            icon={timeIcon}
            title={active ? undefined : label + " · " + time}
            interactive={!active}
            keyboard={!active}
            bubblingMouseEvents={false}
            eventHandlers={active ? undefined : { click: choose }}
          />
        )}
      </Fragment>
    );
  });
}

function TripLayer({
  id,
  name,
  side,
  point,
  finish,
  destination,
  selectedRoute,
  fromBase,
  renderer,
  color,
  index,
  map,
  border,
  attempt,
  onResult,
  onChoose,
  onDrag,
}: Trip & {
  point?: Point;
  finish?: Point;
  destination?: Point;
  selectedRoute: number;
  fromBase: boolean;
  renderer: Renderer;
  color: string;
  index: number;
  map: MapInfo;
  border: Props["border"];
  attempt: number;
  onResult: (id: string, output: TripOutput) => void;
  onChoose: (index: number) => void;
  onDrag: (point: Point) => boolean;
}) {
  const x = point?.x;
  const y = point?.y;
  const origin = useMemo(() => (x === undefined || y === undefined ? undefined : { x, y }), [x, y]);
  const result = useRoute(map, border, origin, finish, name, attempt, fromBase);
  const current = result?.start === origin && result?.finish === finish ? result : undefined;
  useEffect(() => {
    if (current) onResult(id, current);
  }, [current, id, onResult]);
  const vehicleIcon = useMemo(
    () =>
      icon({
        iconUrl: iconUrl(
          catalog.find((entry) => entry.name === name)?.icon ?? "map_jeep",
          side ?? "blue",
        ),
        className: "nav-interactive navigator-vehicle-pin",
        iconSize: [27, 27],
        iconAnchor: [13, 13],
      }),
    [name, side],
  );
  const position = destination ?? origin;
  const fastest = current?.route;
  const paths = fastest && fastest !== "missing" ? [fastest, ...(current.alternatives ?? [])] : [];
  const indexSelected = paths[selectedRoute] ? selectedRoute : 0;
  const route = paths[indexSelected];
  return (
    <>
      <RoutePreviews
        routes={paths}
        selected={indexSelected}
        renderer={renderer}
        color={color}
        offset={(index + 1) * 0.035}
        onChoose={onChoose}
      />
      {route && (
        <Polyline
          positions={route.points.map(({ x, y }) => toLatLng(x, y))}
          interactive={false}
          smoothFactor={0}
          renderer={renderer}
          className="navigator-fleet-path"
          pathOptions={{ color, weight: 5, dashArray: "10 18", dashOffset: String(index * 6) }}
        />
      )}
      {position && (
        <Marker
          position={toLatLng(position.x, position.y)}
          icon={vehicleIcon}
          title={name}
          draggable
          bubblingMouseEvents={false}
          eventHandlers={{
            dragend: (event) => {
              if (!onDrag(fromLatLng(event.target.getLatLng())))
                event.target.setLatLng(toLatLng(position.x, position.y));
            },
          }}
        >
          <Tooltip className="nav-interactive" direction="top" offset={[0, -13]}>
            {name}
            {route && " · " + fmtTime(route.seconds)}
          </Tooltip>
        </Marker>
      )}
    </>
  );
}

export default function Navigator({ map, border, panel, teams, us, mains }: Props) {
  const routeRenderer = useMemo(() => svg({ padding: 0.5 }), []);
  const [routeSelections, setRouteSelections] = useState<Record<string, number>>({});
  const [pendingTrip, setPendingTrip] = useState<string>();
  const [collapsed, setCollapsed] = useState(false);
  const [selectedScope, setScope] = useState<"all" | keyof Teams>("all");
  const [extra, setExtra] = useState<Trip[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [destinations, setDestinations] = useState<Record<string, Point>>({});
  const [outputs, setOutputs] = useState<Record<string, TripOutput>>({});
  const sides = useMemo(() => {
    const list = (side: keyof Teams) => {
      const team = teams[side];
      const deck = deckOf(team, side, us);
      if (deck) return vehicleList(deck.vehicles);
      if (!team.faction) return [];
      return vehicleList(
        UNITS.filter(
          (unit) =>
            unit.faction === team.faction &&
            (!team.layer ||
              isUnitAllowedOnLayer(team.layer, side, unit.faction, unit.type, unit.id, us)),
        ).flatMap((unit) => deckOf({ ...team, type: unit.type }, side, us)?.vehicles ?? []),
      );
    };
    return { blue: list("blue"), red: list("red") };
  }, [teams, us]);
  const scope = selectedScope !== "all" && !sides[selectedScope].length ? "all" : selectedScope;
  const vehicles = scope === "all" ? catalog : sides[scope];
  const [selectedVehicle, setVehicle] = useState("");
  const [baseVehicles, setBaseVehicles] = useState<Partial<Record<keyof Teams, string>>>({});
  const vehicle =
    selectedVehicle && !vehicles.some(({ name }) => name === selectedVehicle)
      ? (vehicles[0]?.name ?? "")
      : selectedVehicle;
  const [start, setStart] = useState<Point>();
  const [finish, setFinish] = useState<Point>();
  const [editing, setEditing] = useState<Endpoint | null>();
  const [focus, setFocus] = useState<Point[]>();
  const [resetKey, setResetKey] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [invalid, setInvalid] = useState(false);
  const result = useRoute(map, border, start, finish, vehicle, attempt);
  const currentResult =
    result?.start === start && result?.finish === finish && result?.vehicle === vehicle
      ? result
      : undefined;
  const mainRoute = currentResult?.route;
  const mainPaths =
    mainRoute && mainRoute !== "missing" ? [mainRoute, ...(currentResult.alternatives ?? [])] : [];
  const mainSelected = mainPaths[routeSelections.main] ? routeSelections.main : 0;
  const route: NavigationResult["route"] | undefined = mainPaths.at(mainSelected) ?? mainRoute;
  const chooseRoute = (id: string, index: number) =>
    setRouteSelections((previous) => ({ ...previous, [id]: index }));
  const currentVehicle = catalog.find(({ name }) => name === vehicle);
  const roster = (["blue", "red"] as const).flatMap((side) =>
    sides[side].map(({ name }) => ({ id: `${side}:${name}`, name, side })),
  );
  const firstOnBase = (["blue", "red"] as const).flatMap((side) => {
    const first =
      roster.find((trip) => trip.side === side && trip.name === baseVehicles[side]) ??
      roster.find((trip) => trip.side === side);
    return first && mains?.[side === "blue" ? us : 1 - us] && !removed.includes(first.id)
      ? [first]
      : [];
  });
  const selectedTrips = [
    ...firstOnBase,
    ...extra.filter(
      ({ id }) =>
        !firstOnBase.some((trip) => trip.id === id) &&
        (!id.includes(":") || roster.some((trip) => trip.id === id)),
    ),
  ];
  const trips = selectedTrips.slice(0, 5).map((trip, i) => {
    const base = trip.side && mains?.[trip.side === "blue" ? us : 1 - us];
    const point = base ? { x: base[0], y: base[1] } : start;
    const destination = destinations[trip.id];
    const tripFinish = destination ?? finish;
    const color = tripColors[i % tripColors.length];
    const output = outputs[trip.id];
    const current =
      output &&
      output.start?.x === point?.x &&
      output.start?.y === point?.y &&
      output.finish === tripFinish &&
      output.attempt === attempt
        ? output
        : undefined;
    const fastest = current?.route;
    const issue = current?.startIssue ?? current?.finishIssue;
    const paths =
      fastest && fastest !== "missing" ? [fastest, ...(output?.alternatives ?? [])] : [];
    const selected = paths[routeSelections[trip.id]] ? routeSelections[trip.id] : 0;
    return {
      ...trip,
      point,
      destination,
      tripFinish,
      fromBase: !!base,
      color,
      paths,
      selected,
      issue,
      path: paths.at(selected) ?? fastest,
    };
  });

  const infantryOption: VehicleOption = {
    id: "",
    label: tr("Пехота"),
    icon: "map_genericinfantry",
  };
  const selectedOption: VehicleOption = currentVehicle
    ? {
        id: vehicle,
        label: vehicle,
        icon: currentVehicle.icon,
        side: scope === "red" ? "red" : "blue",
      }
    : infantryOption;
  const tracks = trips.flatMap(({ id, path, side, name }) =>
    path && path !== "missing" && path.seconds > 0
      ? [
          {
            id,
            route: path,
            url: iconUrl(
              catalog.find((entry) => entry.name === name)?.icon ?? "map_jeep",
              side ?? "blue",
            ),
          },
        ]
      : [],
  );
  if (route && route !== "missing" && route.seconds > 0) {
    tracks.unshift({
      id: "main",
      route,
      url: iconUrl(selectedOption.icon, selectedOption.side ?? "blue"),
    });
  }
  const playbackKey = JSON.stringify(
    tracks.map(({ id, route, url }) => [
      id,
      url,
      route.points[0],
      route.points.at(-1),
      route.seconds,
      routeSelections[id] ?? 0,
    ]),
  );
  const routeGroups: VehicleGroup[] =
    trips.length >= 5
      ? []
      : [
          ...(["blue", "red"] as const)
            .filter((side) => scope === "all" || scope === side)
            .map((side) => ({
              label: `${factionName(teams[side].faction)} · ${tr(side === "blue" ? "Свои" : "Противник")}`,
              options: sides[side].flatMap(({ name, icon }) => {
                const id = `${side}:${name}`;
                return selectedTrips.some((trip) => trip.id === id)
                  ? []
                  : [{ id, label: name, icon, side }];
              }),
            })),
          ...(scope === "all"
            ? [
                {
                  label: tr("Вся техника"),
                  options: catalog
                    .filter(
                      ({ name }) =>
                        name !== vehicle && !selectedTrips.some(({ id }) => id === name),
                    )
                    .map(({ name, icon }) => ({ id: name, label: name, icon })),
                },
              ]
            : []),
        ];

  const hasSpawn = trips.some(({ side, point }) => side && point);
  const picking =
    editing === undefined ? (finish ? null : start || hasSpawn ? "finish" : "start") : editing;
  const hasRouteInputs = !!(finish || Object.keys(destinations).length);

  function chooseBaseVehicle(side: keyof Teams, name: string) {
    const id = side + ":" + name;
    if (pendingTrip === id) {
      setPendingTrip(undefined);
      return;
    }
    const existing = trips.some((trip) => trip.id === id);
    if (!existing && trips.length >= 5) return;
    if (!existing) setExtra((list) => [...list, { id, name, side }]);
    setRemoved((list) => list.filter((entry) => entry !== id));
    setPendingTrip(id);
    setEditing(null);
  }

  function placeTrip(id: string, next: Point) {
    const { x, y } = next;
    if (x < 0 || y < 0 || x >= map.width || y >= map.height || !inside(next, border ?? [])) {
      setInvalid(true);
      return false;
    }
    setInvalid(false);
    setPendingTrip(undefined);
    chooseRoute(id, 0);
    setDestinations((positions) => ({ ...positions, [id]: next }));
    return true;
  }

  function removeTrip(id: string) {
    chooseRoute(id, 0);
    if (pendingTrip === id) setPendingTrip(undefined);
    setRemoved((list) => [...list, id]);
    setExtra((list) => list.filter((trip) => trip.id !== id));
    setDestinations((positions) =>
      Object.fromEntries(Object.entries(positions).filter(([key]) => key !== id)),
    );
    setOutputs((results) =>
      Object.fromEntries(Object.entries(results).filter(([key]) => key !== id)),
    );
  }

  const reportTrip = useCallback((id: string, output: TripOutput) => {
    setOutputs((results) => ({ ...results, [id]: output }));
  }, []);

  function place(endpoint: Endpoint, point: Point, fromGrid = false) {
    const { x, y } = point;
    const { width, height } = map;
    const valid = x >= 0 && y >= 0 && x <= width && y <= height && inside(point, border ?? []);
    setInvalid(!valid);
    if (!valid) return false;
    setPendingTrip(undefined);
    chooseRoute("main", 0);
    if (endpoint === "start") setStart(point);
    else setFinish(point);
    setEditing(
      endpoint === "start" && !finish
        ? "finish"
        : endpoint === "finish" && !start && !hasSpawn
          ? "start"
          : null,
    );
    if (fromGrid) {
      const other = endpoint === "start" ? finish : start;
      setFocus(other ? [point, other] : [point]);
    }
    return true;
  }

  const select = (point: Point) => {
    if (pendingTrip) placeTrip(pendingTrip, point);
    else if (picking) place(picking, point);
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
    : pendingTrip
      ? "Укажите финиш для выбранной техники"
      : picking === "start"
        ? "Поставь точку старта"
        : !finish && hasSpawn
          ? "Перетащите технику с базы или поставьте общий финиш"
          : !start
            ? ""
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
              <FlagIcon /> <span>{tr("Навигатор")}</span>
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
                {endpoints.map((endpoint) => {
                  const point = endpoint === "start" ? start : finish;
                  return (
                    <PointField
                      key={`${endpoint}-${resetKey}-${point?.x}-${point?.y}`}
                      endpoint={endpoint}
                      point={point}
                      active={picking === endpoint}
                      issue={endpoint === "start" ? startIssue : finishIssue}
                      onPick={() => {
                        setPendingTrip(undefined);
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
              <VehiclePicker
                label={tr("Выбрать технику")}
                current={selectedOption}
                filters={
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
                        }}
                      >
                        {side === "all"
                          ? tr("Вся техника")
                          : teams[side].faction || tr(side === "blue" ? "Свои" : "Противник")}
                      </button>
                    ))}
                  </div>
                }
                groups={[
                  {
                    label: scope === "all" ? tr("Вся техника") : factionName(teams[scope].faction),
                    options: [
                      infantryOption,
                      ...vehicles.map(({ name, icon }) => ({
                        id: name,
                        label: name,
                        icon,
                        side: scope === "red" ? ("red" as const) : ("blue" as const),
                      })),
                    ],
                  },
                ]}
                onChoose={(name) => {
                  chooseRoute("main", 0);
                  setVehicle(name);
                  if (scope !== "all" && name) {
                    setBaseVehicles((current) => ({ ...current, [scope]: name }));
                    setRemoved((list) => list.filter((id) => id !== `${scope}:${name}`));
                  }
                }}
              />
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
              {(route === "missing" || trips.some(({ path }) => path === "missing")) && (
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
                  {mainPaths.length > 1 ? (
                    <RouteChoices
                      routes={mainPaths}
                      selected={mainSelected}
                      onChoose={(index) => chooseRoute("main", index)}
                    />
                  ) : (
                    <>
                      <strong>≈ {fmtTime(route.seconds)}</strong>
                      <span>
                        {Math.round(route.metres).toLocaleString(locale)} {tr("м")}
                      </span>
                    </>
                  )}
                </div>
              )}
              {trips.map(
                ({ id, name, side, color, point, path, paths, selected, issue, tripFinish }) => (
                  <div
                    key={id}
                    className="navigator-summary navigator-trip"
                    style={{ borderInlineStartColor: color }}
                  >
                    <span className="navigator-vehicle">
                      <VehicleBadge
                        icon={catalog.find((entry) => entry.name === name)?.icon ?? "map_jeep"}
                        side={side}
                      />
                      <span>{name}</span>
                      <button
                        type="button"
                        aria-label={`${tr("Убрать маршрут")} · ${name}`}
                        onClick={() => removeTrip(id)}
                      >
                        ×
                      </button>
                    </span>
                    {paths.length > 1 ? null : path && path !== "missing" ? (
                      <>
                        <strong style={{ color }}>≈ {fmtTime(path.seconds)}</strong>
                        <span>
                          {Math.round(path.metres).toLocaleString(locale)} {tr("м")}
                        </span>
                      </>
                    ) : (
                      <span>
                        {tr(
                          path === "missing"
                            ? "Не удалось загрузить данные для маршрута"
                            : issue
                              ? issueLabel[issue]
                              : path === null
                                ? "Проходимый маршрут не найден"
                                : !point
                                  ? "Поставь точку старта"
                                  : !tripFinish
                                    ? "Поставь точку финиша"
                                    : "Прокладываем маршрут…",
                        )}
                      </span>
                    )}
                    <RouteChoices
                      routes={paths}
                      selected={selected}
                      onChoose={(index) => chooseRoute(id, index)}
                    />
                  </div>
                ),
              )}
              {(finish || hasSpawn) && (
                <VehiclePicker
                  label={tr("Добавить маршрут")}
                  groups={routeGroups}
                  onChoose={(id) => {
                    const trip = roster.find((entry) => entry.id === id) ?? { id, name: id };
                    setExtra((list) => [...list, trip]);
                    setRemoved((list) => list.filter((entry) => entry !== id));
                  }}
                />
              )}
              {(start || hasRouteInputs) && (
                <div className="navigator-actions">
                  <button
                    type="button"
                    disabled={!hasRouteInputs || (!start && !hasSpawn)}
                    onClick={() => {
                      setFocus([
                        ...(route && route !== "missing"
                          ? route.points
                          : [start, finish].filter((p): p is Point => !!p)),
                        ...trips.flatMap(({ path, point, tripFinish }) =>
                          path && path !== "missing"
                            ? path.points
                            : point && tripFinish
                              ? [point, tripFinish]
                              : [],
                        ),
                      ]);
                    }}
                  >
                    <MapIcon /> <span>{tr("Показать маршрут")}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!start && !hasRouteInputs}
                    onClick={() => {
                      setPendingTrip(undefined);
                      setRouteSelections({});
                      setStart(undefined);
                      setFinish(undefined);
                      setEditing(undefined);
                      setInvalid(false);
                      setDestinations({});
                      setResetKey((key) => key + 1);
                    }}
                  >
                    {tr("Сбросить")}
                  </button>
                </div>
              )}
            </aside>
          )}
          {collapsed && (route || trips.some(({ path }) => path && path !== "missing")) && (
            <div className="navigator-compact-times">
              {route && route !== "missing" && (
                <span>
                  {vehicle || tr("Пехота")} · {fmtTime(route.seconds)}
                </span>
              )}
              {trips.map(
                ({ id, name, path, color }) =>
                  path &&
                  path !== "missing" && (
                    <span key={id} style={{ color }}>
                      {name} · {fmtTime(path.seconds)}
                    </span>
                  ),
              )}
            </div>
          )}
          <RoutePlayer key={playbackKey} tracks={tracks} />
        </section>,
        panel,
      )}
      <MapFocus points={focus} panel={panel} />
      <Clicks select={select} />
      {(["blue", "red"] as const).map((side) => {
        const point = mains?.[side === "blue" ? us : 1 - us];
        return (
          point &&
          teams[side].faction &&
          sides[side].length > 0 && (
            <BaseRoster
              key={side}
              point={point}
              side={side}
              faction={teams[side].faction}
              vehicles={sides[side]}
              selected={pendingTrip}
              onChoose={(name) => chooseBaseVehicle(side, name)}
            />
          )
        );
      })}
      <RoutePreviews
        routes={mainPaths}
        selected={mainSelected}
        renderer={routeRenderer}
        onChoose={(index) => chooseRoute("main", index)}
      />
      {route && route !== "missing" && (
        <>
          <Polyline
            positions={route.points.map(({ x, y }) => toLatLng(x, y))}
            renderer={routeRenderer}
            interactive={false}
            smoothFactor={0}
            pathOptions={{ color: "#231a10", opacity: 0.9, weight: 8 }}
          />
          <Polyline
            positions={route.points.map(({ x, y }) => toLatLng(x, y))}
            interactive={false}
            smoothFactor={0}
            renderer={routeRenderer}
            pathOptions={{ color: "#ffd250", weight: 4 }}
          />
        </>
      )}
      {trips.map(
        ({ id, name, point, side, color, tripFinish, destination, fromBase, selected }, index) => (
          <TripLayer
            key={id}
            id={id}
            name={name}
            point={point}
            finish={tripFinish}
            destination={destination}
            selectedRoute={selected}
            fromBase={fromBase}
            renderer={routeRenderer}
            color={color}
            side={side}
            index={index}
            map={map}
            border={border}
            attempt={attempt}
            onResult={reportTrip}
            onChoose={(index) => chooseRoute(id, index)}
            onDrag={(next) => placeTrip(id, next)}
          />
        ),
      )}
      {endpoints.map((endpoint) => {
        const point = endpoint === "start" ? start : finish;
        return (
          point && (
            <Marker
              key={endpoint}
              position={toLatLng(point.x, point.y)}
              icon={pins[endpoint]}
              bubblingMouseEvents={false}
              title={tr(endpointLabel[endpoint])}
              draggable
              eventHandlers={{
                dragend: (event) => {
                  if (!place(endpoint, fromLatLng(event.target.getLatLng())))
                    event.target.setLatLng(toLatLng(point.x, point.y));
                },
              }}
            >
              <Tooltip className="nav-interactive" direction="top" offset={[0, -31]}>
                {tr(endpointLabel[endpoint])} · {gridRef(point.x, point.y)}
              </Tooltip>
            </Marker>
          )
        );
      })}
    </>
  );
}
