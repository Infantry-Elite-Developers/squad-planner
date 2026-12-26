import { useEffect, useMemo, useState } from "react";
import {
  MapContainer,
  ImageOverlay,
  Circle,
  Marker,
  Polygon,
  Polyline,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { CARPET_WIDTH, stripCorners, isFire } from "../cmd";
import { fireOutline } from "../components/FireZones";
import { CRS, DomEvent, divIcon, type Point as Pixel } from "leaflet";
import "leaflet/dist/leaflet.css";
import Grid from "../components/Grid";
import { gunIcon } from "../components/gunIcon";
import { MapIcon, PlusIcon } from "../components/Icons";
import { weapon } from "../ballistics";
import { iconUrl, objName } from "../objects";
import { mapBounds, toLatLng, type Point } from "../map/coords";
import { mapsInfo, type MapInfo } from "../map/maps";
import { randomized, type Solved } from "../map/solver";
import type { Layer } from "../data/types";
import { gridRef } from "../map/grid";
import { allPts } from "../map/lanes";
import { center, outline, type Zones } from "../map/shapes";
import { tr } from "../i18n";
import type { Plan } from "./state";

type Props = {
  map: MapInfo;
  layer: Layer;
  result: Solved;
  side: number;
  plan?: Plan;
  hover: number | null;
  focus: Point | { objective: number } | null;
  choose: (id: number) => void;
  reverse: () => void;
  grid: boolean;
  names: boolean;
  zones?: Zones;
};

const zoomSnap = 0.25;
const zoomDelta = 0.5;

function useWheelZoom() {
  const view = useMap();
  useEffect(() => {
    const container = view.getContainer();
    let delta = 0;
    let anchor: Pixel;
    let busy = false;
    let timer: number | undefined;

    const apply = () => {
      timer = undefined;
      if (busy || !delta) return;
      const current = view.getZoom();
      const steps = Math.max(1, Math.round(Math.abs(delta) / 30));
      const change = Math.sign(delta) * Math.min(4, steps * zoomSnap);
      delta = 0;
      const target = Math.min(view.getMaxZoom(), Math.max(view.getMinZoom(), current + change));
      if (target === current) return;
      busy = true;
      view.setZoomAround(anchor, target, { animate: true });
    };
    const zoomStart = () => {
      busy = true;
    };
    const zoomEnd = () => {
      busy = false;
      if (delta && timer === undefined) timer = window.setTimeout(apply, 0);
    };
    const wheel = (event: WheelEvent) => {
      const amount = DomEvent.getWheelDelta(event);
      if (!amount) return;
      event.preventDefault();
      anchor = view.mouseEventToContainerPoint(event);
      delta += amount;
      if (!busy && timer === undefined) timer = window.setTimeout(apply, 30);
    };
    container.addEventListener("wheel", wheel, { passive: false });
    view.on("zoomstart", zoomStart);
    view.on("zoomend", zoomEnd);
    return () => {
      container.removeEventListener("wheel", wheel);
      window.clearTimeout(timer);
      view.off("zoomstart", zoomStart);
      view.off("zoomend", zoomEnd);
    };
  }, [view]);
}

function Controls({ map, focus, geometry }: Pick<GeometryProps, "map" | "focus" | "geometry">) {
  const view = useMap();
  useWheelZoom();
  useEffect(() => {
    let fittedZoom: number | undefined;
    const observer = new ResizeObserver(() => {
      const wasFitted = fittedZoom === undefined || view.getZoom() <= fittedZoom;
      view.invalidateSize({ debounceMoveend: true });
      const { x, y } = view.getSize();
      if (x <= 20 || y <= 20) return;
      const zoom = Math.log2(Math.min((x - 20) / map.width, (y - 20) / map.height));
      fittedZoom = Math.floor(zoom / zoomSnap) * zoomSnap;
      view.setMinZoom(fittedZoom);
      if (wasFitted) view.setView(boundsCenter(map), fittedZoom, { animate: false });
    });
    observer.observe(view.getContainer());
    return () => observer.disconnect();
  }, [map, view]);
  useEffect(() => {
    if (!focus) return;
    const at =
      "objective" in focus ? geometry.get(focus.objective)?.at : toLatLng(focus.x, focus.y);
    if (at) view.setView(at, Math.max(view.getZoom(), view.getMinZoom() + 1.5));
  }, [focus, geometry, view]);
  return (
    <div className="map-tools" onDoubleClick={(e) => e.stopPropagation()}>
      <button title={tr("Увеличить")} onClick={() => view.zoomIn(zoomDelta, { animate: true })}>
        <PlusIcon />
      </button>
      <button title={tr("Уменьшить")} onClick={() => view.zoomOut(zoomDelta, { animate: true })}>
        −
      </button>
      <button
        title={tr("Масштаб по умолчанию")}
        onClick={() => view.setView(boundsCenter(map), view.getMinZoom())}
      >
        <MapIcon />
      </button>
    </div>
  );
}

const boundsCenter = (map: MapInfo) => toLatLng(map.width / 2, map.height / 2);

function captureGeometry(map: MapInfo, layer: Layer, zones?: Zones) {
  const points = mapsInfo[map.id].points;
  return new Map(
    allPts(layer).map((id) => {
      const { x, y } = points[id];
      const zone = zones?.[`${layer.id}:${id}`] ?? zones?.[id];
      const shape = zone && outline(zone);
      const flag: [number, number] = [-y, x];
      return [id, { shape, at: shape ? center(shape, flag) : flag }] as const;
    }),
  );
}

type GeometryProps = Props & { geometry: ReturnType<typeof captureGeometry> };

function PointMarkers({
  map,
  layer,
  result,
  side,
  hover,
  choose,
  reverse,
  names,
  geometry,
}: GeometryProps) {
  const view = useMap();
  const [zoom, setZoom] = useState(view.getZoom());
  useMapEvents({ zoomend: () => setZoom(view.getZoom()) });
  const points = mapsInfo[map.id].points;
  const labels: { x: number; y: number; w: number }[] = [];
  const rank = (id: number) =>
    id === hover ? 3 : result.pinned.has(id) ? 2 : result.steps.get(id)?.has(result.next) ? 1 : 0;
  const sorted = [...result.steps].sort(([a], [b]) => rank(b) - rank(a));
  return (
    <>
      {layer.mains.map(([x, y], i) => (
        <Marker
          key={`base-${i}`}
          position={toLatLng(x, y)}
          zIndexOffset={400}
          icon={divIcon({
            className: "base " + (side === i ? "friendly" : "enemy"),
            html: "M",
            iconSize: [29, 29],
          })}
          title={tr("База")}
          eventHandlers={{
            click: () => {
              if (i !== side) reverse();
            },
          }}
        />
      ))}
      {sorted.map(([id, steps]) => {
        const p = points[id];
        const selected = result.pinned.has(id);
        const next = !selected && steps.has(result.next);
        const num =
          result.pinned.get(id) ??
          (next ? result.next : [...steps].sort((a, b) => a - b).join("/"));
        const { at } = geometry.get(id)!;
        const x = at[1] * 2 ** zoom,
          y = -at[0] * 2 ** zoom,
          w = p.name.length * 3.1 + 4;
        const active = hover === id;
        const priority = selected || next || active;
        const crowded = sorted.some(
          ([other]) =>
            other !== id &&
            Math.hypot(points[other].x - p.x, points[other].y - p.y) * 2 ** zoom < 36,
        );
        const dot = !priority && crowded;
        const size = priority ? 28 : dot ? 10 : 21;
        const offset = size / 2 + 9;
        const slot = [offset, -offset].find(
          (d) =>
            !labels.some((l) => Math.abs(l.x - x) < w + l.w && Math.abs(l.y - y - d) < 16) &&
            !sorted.some(
              ([other]) =>
                other !== id &&
                Math.abs(points[other].x * 2 ** zoom - x) < w + 12 &&
                Math.abs(points[other].y * 2 ** zoom - y - d) < 19,
            ),
        );
        const visible = names && !dot && (active || slot !== undefined);
        if (visible) labels.push({ x, y: y + (slot ?? offset), w });
        const node = document.createElement("span");
        node.textContent = dot ? "" : String(num);
        const label = document.createElement("b");
        label.textContent = p.name;
        if (slot === -offset) label.className = "above";
        if (visible) node.append(label);
        return (
          <Marker
            key={id}
            position={at}
            title={p.name + " · " + gridRef(p.x, p.y)}
            zIndexOffset={rank(id) * 1000}
            icon={divIcon({
              className:
                "objective" +
                (selected ? " picked" : next ? " next" : dot ? " dot" : "") +
                (active ? " hovered" : ""),
              html: node,
              iconSize: [dot ? size : Math.max(size, String(num).length * 6 + 10), size],
            })}
            eventHandlers={{ click: () => choose(id) }}
          />
        );
      })}
    </>
  );
}

function LayerGeometry({ map, layer, result, side, geometry }: GeometryProps) {
  const points = mapsInfo[map.id].points;
  const home = side === 0 ? layer.mains[0] : layer.mains[1];
  const far = side === 0 ? layer.mains[1] : layer.mains[0];
  const chain = [...result.steps]
    .filter(([id, steps]) => !randomized(layer) || (result.pinned.has(id) && steps.size === 1))
    .map(([id, steps]) => ({ step: Math.min(...steps), at: geometry.get(id)!.at }))
    .sort((a, b) => a.step - b.step);
  const runs: (typeof chain)[] = [];
  let run: typeof chain = [];
  const full = [{ step: 0, at: [-home[1], home[0]] as [number, number] }, ...chain];
  if (chain.some((entry) => entry.step === result.last))
    full.push({ step: result.last + 1, at: [-far[1], far[0]] });
  full.forEach((entry, index) => {
    if (index && entry.step !== full[index - 1].step + 1) {
      if (run.length > 1) runs.push(run);
      run = [];
    }
    run.push(entry);
  });
  if (run.length > 1) runs.push(run);
  return (
    <>
      {[...result.steps].map(([id, steps]) => {
        const point = points[id];
        const { shape, at } = geometry.get(id)!;
        const pinned = result.pinned.has(id);
        const next = !pinned && steps.has(result.next);
        const pathOptions = {
          color: pinned ? "#ffd24a" : "#f4f4f4",
          weight: pinned ? 2.5 : 1.5,
          opacity: pinned || next ? 0.75 : 0.4,
          fillColor: pinned ? "#ffd24a" : "#fff",
          fillOpacity: pinned ? 0.18 : next ? 0.08 : 0.035,
        };
        return shape ? (
          <Polygon
            key={`area-${id}`}
            noClip
            positions={shape}
            interactive={false}
            pathOptions={pathOptions}
          />
        ) : (
          <Circle
            key={`area-${id}`}
            center={at}
            radius={point.r}
            interactive={false}
            pathOptions={pathOptions}
          />
        );
      })}
      {runs.map((part, index) => (
        <Polyline
          key={`lane-shadow-${index}`}
          noClip
          positions={part.map((entry) => entry.at)}
          interactive={false}
          pathOptions={{ color: "#090a0d", weight: 4, opacity: 0.65, lineCap: "round" }}
        />
      ))}
      {runs.map((part, index) => (
        <Polyline
          key={`lane-${index}`}
          noClip
          positions={part.map((entry) => entry.at)}
          interactive={false}
          pathOptions={{ color: "#e8e8e8", weight: 2, opacity: 0.6, lineCap: "round" }}
        />
      ))}
    </>
  );
}

function Markers({ plan }: { plan: Plan }) {
  return (
    <>
      {plan.objects.map((o) => (
        <Marker
          key={o.id}
          position={toLatLng(o.x, o.y)}
          title={objName(o)}
          icon={divIcon({
            className: "plan-object",
            html: `<img style="transform:rotate(${o.angle ?? 0}deg)" src=".${iconUrl(o.type, o.side)}">`,
            iconSize: [25, 25],
          })}
          zIndexOffset={3000}
        />
      ))}
      {plan.zones.map((zone) => {
        const { id, a, b } = zone;
        const options = {
          color: isFire(zone) ? (zone.c ?? "#ff8a1f") : "#e3343b",
          weight: 1.5,
          fillOpacity: 0.14,
        };
        const position = (p: Point) => toLatLng(p.x, p.y);
        if (zone.kind === "plane")
          return (
            <Polyline
              key={id}
              noClip
              positions={[a, b].map(position)}
              pathOptions={options}
              interactive={false}
            />
          );
        if (isFire(zone) || zone.kind === "carpet") {
          const points = isFire(zone) ? fireOutline(zone) : stripCorners(a, b, CARPET_WIDTH);
          return (
            <Polygon
              key={id}
              noClip
              positions={points.map(position)}
              pathOptions={options}
              interactive={false}
            />
          );
        }
        return (
          <Circle
            key={id}
            center={position(a)}
            radius={Math.hypot(b.x - a.x, b.y - a.y)}
            pathOptions={options}
            interactive={false}
          />
        );
      })}
      {plan.guns.map((g) => {
        const position = toLatLng(g.x, g.y);
        const icon = g.w === "own" ? "" : weapon(g.w).icon;
        return <GunMarker key={g.id} gun={g} icon={icon} position={position} />;
      })}
      {plan.marks.map((m) => {
        const color =
          m.valid === false ? "#858585" : m.c && /^#[0-9a-f]{6}$/i.test(m.c) ? m.c : "#ff702e";
        const pin = document.createElement("div");
        pin.style.color = color;
        pin.innerHTML =
          '<svg viewBox="0 0 28 34"><path d="M14 33.5C14 33.5 3.5 22.5 3.5 12.5a10.5 10.5 0 1 1 21 0c0 10-10.5 21-10.5 21z"/></svg>';
        const n = document.createElement("b");
        n.textContent = String(m.n);
        pin.append(n);
        const text =
          m.valid === false
            ? tr("Не достать")
            : m.valid
              ? [
                  m.aim && `${tr("Прицел")} ${m.aim}`,
                  `${m.bearing!.toFixed(1)}°`,
                  `${Math.round(m.dist!)} ${tr("м")}`,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : "";
        return (
          <Marker
            key={m.id}
            position={toLatLng(m.x, m.y)}
            zIndexOffset={5000}
            icon={divIcon({
              className: "target",
              html: pin,
              iconSize: [28, 34],
              iconAnchor: [14, 34],
            })}
          >
            <Tooltip direction="top" offset={[0, -32]}>
              {[m.name, text].filter(Boolean).join(" · ") || gridRef(m.x, m.y)}
            </Tooltip>
          </Marker>
        );
      })}
    </>
  );
}

function GunMarker({
  gun,
  position,
  icon,
}: {
  gun: Plan["guns"][number];
  position: ReturnType<typeof toLatLng>;
  icon: string;
}) {
  return (
    <>
      <Circle
        center={position}
        radius={gun.radius}
        interactive={false}
        pathOptions={{ color: gun.c, dashArray: "6 6", weight: 2, fillOpacity: 0.05 }}
      />
      {gun.min > 0 && (
        <Circle
          center={position}
          radius={gun.min}
          interactive={false}
          pathOptions={{ color: "#ff5555", dashArray: "3 4", weight: 1.5 }}
        />
      )}
      <Marker
        position={position}
        icon={gunIcon(icon, gun.n, gun.c, [], true, ".")}
        zIndexOffset={4000}
        title={tr("Орудие") + " " + gun.n}
      />
    </>
  );
}

export default function TacticalMap(props: Props) {
  const { map, layer, plan, zones } = props;
  const geometry = useMemo(() => captureGeometry(map, layer, zones), [map, layer, zones]);
  const bounds = mapBounds(map.width, map.height);
  return (
    <MapContainer
      key={map.id}
      crs={CRS.Simple}
      bounds={bounds}
      maxBounds={bounds}
      maxBoundsViscosity={1}
      minZoom={-6}
      maxZoom={1}
      zoomSnap={zoomSnap}
      zoomDelta={zoomDelta}
      scrollWheelZoom={false}
      bounceAtZoomLimits={false}
      attributionControl={false}
      zoomControl={false}
      trackResize={false}
      className="tactical-map"
    >
      <ImageOverlay url={"." + map.image.replace(/\.webp$/i, ".avif")} bounds={bounds} />
      {props.grid && <Grid width={map.width} height={map.height} grid100 noClip />}
      <LayerGeometry {...props} geometry={geometry} />
      <PointMarkers {...props} geometry={geometry} />
      {plan && <Markers plan={plan} />}
      <Controls map={map} focus={props.focus} geometry={geometry} />
    </MapContainer>
  );
}
