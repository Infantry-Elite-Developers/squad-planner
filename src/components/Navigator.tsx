import { useEffect, useRef, useState } from "react";
import { CRS } from "leaflet";
import {
  CircleMarker,
  ImageOverlay,
  MapContainer,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { fromLatLng, mapBounds, toLatLng, type Point } from "../map/coords";
import { mapSpeed, type MapInfo } from "../map/maps";
import { tileUrl, type TileInfo } from "../map/tiles";
import { inside, type Mobility, type Route } from "../map/navigation";
import { speedLimit } from "../map/navigationProfiles";
import { fmtTime, moveInfo, moveKmh, type MoveClass } from "../speeds";
import { locale, tr } from "../i18n";
import units from "../data/units.json";
import tiles from "../data/tiles.json";
import "./navigator.css";

type Props = { map: MapInfo; border?: [number, number][]; onClose: () => void };
type Vehicle = { name: string; icon: string };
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
  const [invalid, setInvalid] = useState(false);
  const [result, setResult] = useState<{
    start: Point;
    finish: Point;
    vehicle: string;
    route: Route | null | "missing";
    hasDepth: boolean;
    hasObstacles: boolean;
    hasInfantryObstacles: boolean;
    hasMaterials: boolean;
    hasSdkMaterials: boolean;
    hasMappedWater: boolean;
  }>();
  const { width, height, id } = map;
  const bounds = mapBounds(width, height);
  const tile = (tiles as Record<string, TileInfo>)[id];
  const route =
    result?.start === start && result?.finish === finish && result?.vehicle === vehicle
      ? result?.route
      : undefined;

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
    worker.onmessage = ({
      data,
    }: MessageEvent<{
      route: Route | null | "missing";
      hasDepth: boolean;
      hasObstacles: boolean;
      hasInfantryObstacles: boolean;
      hasMaterials: boolean;
      hasSdkMaterials: boolean;
      hasMappedWater: boolean;
    }>) => setResult({ start, finish, vehicle, ...data });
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
  }, [start, finish, vehicle, vehicles, id, width, height, border]);

  function select(point: Point) {
    const { x, y } = point;
    const valid = x >= 0 && y >= 0 && x <= width && y <= height && inside(point, border ?? []);
    setInvalid(!valid);
    if (!valid) return;
    if (!start || finish) {
      setStart(point);
      setFinish(undefined);
    } else {
      setFinish(point);
    }
  }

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
            : route === null
              ? "Проходимый маршрут не найден"
              : "Нажми на карту, чтобы начать новый маршрут";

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
          {tr("Навигатор")} <small>{map.name}</small>
        </h2>
        <button type="button" aria-label={tr("Закрыть")} onClick={() => box.current?.close()}>
          ×
        </button>
      </header>
      <div className="navigator-controls">
        <label>
          {tr("Профиль движения")}
          <select value={vehicle} onChange={(e) => setVehicle(e.target.value)}>
            <option value="">{tr("Пехота")}</option>
            {vehicles.map(([name]) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <span role="status">{tr(status)}</span>
        {route && route !== "missing" && (
          <strong>
            ≈ {fmtTime(route.seconds)} · {Math.round(route.metres).toLocaleString(locale)} {tr("м")}
          </strong>
        )}
        <button
          type="button"
          disabled={!start}
          onClick={() => {
            setStart(undefined);
            setFinish(undefined);
            setInvalid(false);
          }}
        >
          {tr("Сбросить")}
        </button>
      </div>
      <MapContainer
        crs={CRS.Simple}
        bounds={bounds}
        maxBounds={bounds}
        minZoom={-6}
        maxZoom={2}
        zoomSnap={0.25}
        zoomDelta={0.5}
        attributionControl={false}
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
        <Clicks select={select} />
        {border && border.length >= 3 && (
          <Polyline
            positions={[...border, border[0]].map(([x, y]) => toLatLng(x, y))}
            interactive={false}
            pathOptions={{ color: "#ed765c", weight: 1.5, dashArray: "5 4" }}
          />
        )}
        {route && route !== "missing" && (
          <Polyline
            positions={route.points.map(({ x, y }) => toLatLng(x, y))}
            interactive={false}
            smoothFactor={0}
            pathOptions={{ color: "#ffd250", weight: 4 }}
          />
        )}
        {[start, finish].map(
          (point, index) =>
            point && (
              <CircleMarker
                key={index}
                interactive={false}
                center={toLatLng(point.x, point.y)}
                radius={7}
                pathOptions={{
                  color: "#fff",
                  fillColor: index ? "#ff8c56" : "#ffd250",
                  fillOpacity: 1,
                }}
              >
                <Tooltip permanent direction="top">
                  {tr(index ? "Финиш" : "Старт")}
                </Tooltip>
              </CircleMarker>
            ),
        )}
      </MapContainer>
      <footer>
        {tr(
          id === "albasrah" && result?.hasDepth
            ? "Глубина основного русла рассчитана по рельефу SDK. Дополнительные каналы и переправы размечены по карте."
            : result?.hasDepth
              ? "Глубина рассчитана по рельефу SDK. Предел брода оценён по классу движения. Мосты и типы покрытия могут отличаться от игры."
              : id === "albasrah"
                ? "По карте размечены основное русло, каналы, мосты и основные дороги."
                : result?.hasMappedWater
                  ? "Реки и известные переправы размечены по карте. Глубина бродов неизвестна."
                  : "Предварительная оценка по рельефу.",
        )}{" "}
        {route !== undefined &&
          result?.hasMaterials &&
          tr(
            result.hasSdkMaterials
              ? "Учитываются покрытия из SDK. Скорость и сцепление оценочные."
              : "Типы покрытия определены по карте. Скорость и сцепление оценочные.",
          )}{" "}
        {route !== undefined &&
          tr(
            result?.hasObstacles
              ? "Учтены контуры статических препятствий из SDK и примерная ширина техники."
              : result?.hasInfantryObstacles
                ? "Для пехоты учтены здания. Возможность перелезть ограду оценочная."
                : "Коллизии объектов не учтены.",
          )}{" "}
        {tr(
          speedLimit(vehicle)
            ? "Оценка скорости ограничена параметрами машины из SDK."
            : "Скорость оценена по классу движения.",
        )}
      </footer>
    </dialog>
  );
}
