import { useEffect, useState } from "react";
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
import { CRS, divIcon } from "leaflet";
import "leaflet/dist/leaflet.css";
import Grid from "../components/Grid";
import { gunIcon } from "../components/gunIcon";
import { MapIcon, PlusIcon } from "../components/Icons";
import { weapon } from "../ballistics";
import { iconUrl, objName } from "../objects";
import { mapBounds, toLatLng, type Point } from "../map/coords";
import { mapsInfo, type MapInfo } from "../map/maps";
import type { Solved } from "../map/solver";
import type { Layer } from "../data/types";
import { gridRef } from "../map/grid";
import { tr } from "../i18n";
import type { Plan } from "./state";

type Props = {
  map: MapInfo;
  layer: Layer;
  result: Solved;
  side: number;
  plan?: Plan;
  hover: number | null;
  focus: Point | null;
  choose: (id: number) => void;
  reverse: () => void;
  grid: boolean;
  names: boolean;
};

function Controls({ map, focus }: Pick<Props, "map" | "focus">) {
  const view = useMap();
  const bounds = mapBounds(map.width, map.height);
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      view.invalidateSize({ pan: false });
      const box = mapBounds(map.width, map.height);
      const { x, y } = view.getSize();
      const zoom = Math.log2(Math.min((x - 20) / map.width, (y - 20) / map.height));
      view.setMinZoom(zoom);
      view.fitBounds(box, { padding: [10, 10], animate: false });
    });
    observer.observe(view.getContainer());
    return () => observer.disconnect();
  }, [map, view]);
  useEffect(() => {
    if (focus)
      view.setView(toLatLng(focus.x, focus.y), Math.max(view.getZoom(), view.getMinZoom() + 1.5));
  }, [focus, view]);
  return (
    <div className="map-tools" onDoubleClick={(e) => e.stopPropagation()}>
      <button title={tr("Увеличить")} onClick={() => view.zoomIn()}>
        <PlusIcon />
      </button>
      <button title={tr("Уменьшить")} onClick={() => view.zoomOut()}>
        −
      </button>
      <button
        title={tr("Масштаб по умолчанию")}
        onClick={() => view.fitBounds(bounds, { padding: [10, 10] })}
      >
        <MapIcon />
      </button>
    </div>
  );
}

function PointMarkers({ map, layer, result, side, hover, choose, reverse, names }: Props) {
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
          key={i}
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
        const x = p.x * 2 ** zoom,
          y = p.y * 2 ** zoom,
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
            position={toLatLng(p.x, p.y)}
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
  const { map, plan } = props;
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
      zoomSnap={0.25}
      zoomDelta={0.5}
      wheelDebounceTime={30}
      wheelPxPerZoomLevel={60}
      bounceAtZoomLimits={false}
      attributionControl={false}
      zoomControl={false}
      className="tactical-map"
    >
      <ImageOverlay url={"." + map.image.replace(/\.webp$/i, ".avif")} bounds={bounds} />
      {props.grid && <Grid width={map.width} height={map.height} grid100 />}
      <PointMarkers {...props} />
      {plan && <Markers plan={plan} />}
      <Controls map={map} focus={props.focus} />
    </MapContainer>
  );
}
