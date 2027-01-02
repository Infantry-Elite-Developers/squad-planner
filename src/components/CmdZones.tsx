import { useEffect, useRef, useState, type RefObject } from "react";
import { Circle, Marker, Polygon, Polyline, useMap, useMapEvents } from "react-leaflet";
import { divIcon, type DivIcon, type LeafletEventHandlerFnMap } from "leaflet";
import {
  BUFFER,
  CARPET_WIDTH,
  clampEnd,
  abilityRange,
  abilityIcon,
  abilityInfo,
  isCircle,
  isFire,
  strikeOf,
  stripCorners,
  zoneLabel,
  zoneAbility,
  type CmdZone,
  type Zone,
} from "../cmd";
import { fromLatLng, toLatLng, type Point } from "../map/coords";
import { capsule } from "../map/bombs";
import { ctrlTap } from "../dom";
import { draws, type ToolId } from "../tools";

const RED = "#e3343b";
const ll = (p: Point) => toLatLng(p.x, p.y);
const fit = (p: Point, w: number, h: number): Point => ({
  x: Math.min(Math.max(p.x, 0), w - 1),
  y: Math.min(Math.max(p.y, 0), h - 1),
});
const labels = new Map<string, DivIcon>();
const label = (z: CmdZone, pos: "top" | "below" | "") => {
  const text = zoneLabel(z);
  const ab = zoneAbility(z);
  const key = `${ab.id}${text}${pos}`;
  if (!labels.has(key)) {
    labels.set(
      key,
      divIcon({
        className: `cmd-label ${pos}`,
        html: `<div><img src="${abilityIcon(ab.id)}" alt=""><span>${text}</span></div>`,
        iconSize: [0, 0],
      }),
    );
  }
  return labels.get(key)!;
};

const head = (deg: number) =>
  divIcon({
    className: "arrow-head",
    html: `<div style="transform: rotate(${deg}deg); border-left-color: ${RED}"></div>`,
    iconSize: [20, 20],
  });

const CROSS = 3.5;
const cross = ({ x, y }: Point) =>
  [CROSS, -CROSS].map((d) => [ll({ x: x - CROSS, y: y - d }), ll({ x: x + CROSS, y: y + d })]);

type ShapeProps = {
  z: CmdZone;
  preview?: boolean;
  tool: ToolId;
  onRemove?: (id: string) => void;
  busy?: RefObject<boolean>;
};

function Shape({ z, preview, tool, onRemove, busy }: ShapeProps) {
  const opts = {
    color: RED,
    weight: 2,
    dashArray: "6 4",
    fillColor: RED,
    fillOpacity: preview ? 0.15 : 0.28,
  };
  const on: LeafletEventHandlerFnMap | undefined =
    preview || !onRemove
      ? undefined
      : {
          click: () => {
            if (tool === "eraser") onRemove(z.id);
          },
          contextmenu: (e) => {
            if (ctrlTap(e.originalEvent) || busy?.current) return;
            if (!draws(tool) || tool === "cmd") onRemove(z.id);
          },
        };
  const r = Math.hypot(z.b.x - z.a.x, z.b.y - z.a.y);
  const circle = isCircle(z.kind);
  const halo = {
    color: RED,
    weight: 1.5,
    opacity: 0.9,
    dashArray: "2 4",
    fillColor: RED,
    fillOpacity: preview ? 0.1 : 0.2,
  };
  const strike = z.kind === "plane" ? strikeOf(z) : null;
  const at = strike
    ? {
        x: (strike.a.x + strike.b.x) / 2,
        y: Math.max(strike.a.y, strike.b.y) + (strike.hurt ?? strike.kill),
      }
    : circle
      ? { x: z.a.x, y: z.a.y - r - (z.kind === "arty" ? BUFFER : 0) }
      : { x: (z.a.x + z.b.x) / 2, y: (z.a.y + z.b.y) / 2 };
  const deg = (Math.atan2(z.b.y - z.a.y, z.b.x - z.a.x) * 180) / Math.PI;

  return (
    <>
      {z.kind === "arty" && (
        <Circle center={ll(z.a)} radius={r + BUFFER} pathOptions={halo} interactive={false} />
      )}
      {z.kind === "carpet" && (
        <Polygon
          positions={stripCorners(z.a, z.b, CARPET_WIDTH + 2 * BUFFER, BUFFER).map(ll)}
          pathOptions={halo}
          interactive={false}
        />
      )}
      {isCircle(z.kind) && (
        <Circle
          center={ll(z.a)}
          radius={r}
          pathOptions={opts}
          interactive={!preview}
          eventHandlers={on}
        />
      )}
      {z.kind === "carpet" && (
        <Polygon
          positions={stripCorners(z.a, z.b, CARPET_WIDTH).map(ll)}
          pathOptions={opts}
          interactive={!preview}
          eventHandlers={on}
        />
      )}
      {strike && (
        <>
          {strike.drops.map((d, i) => (
            <Circle
              key={i}
              center={ll(d)}
              radius={strike.hurt ?? strike.kill}
              pathOptions={{ ...halo, fillOpacity: halo.fillOpacity / 2 }}
              interactive={false}
            />
          ))}
          {strike.drops.map((d, i) => (
            <Circle
              key={i}
              center={ll(d)}
              radius={strike.kill}
              pathOptions={{ ...opts, dashArray: undefined }}
              interactive={!preview}
              eventHandlers={on}
            />
          ))}
          {!strike.drops.length && (
            <Polygon
              positions={capsule(strike.a, strike.b, strike.kill).map(ll)}
              pathOptions={{ ...opts, dashArray: undefined }}
              interactive={!preview}
              eventHandlers={on}
            />
          )}
          <Polyline
            positions={[ll(z.a), ll(z.b)]}
            pathOptions={{ color: RED, weight: strike.drops.length ? 3 : 6, opacity: 0.9 }}
            interactive={!preview}
            eventHandlers={on}
          />
          <Marker position={ll(z.b)} icon={head(deg)} interactive={false} />
          {strike.drops.map((d, i) => (
            <Polyline
              key={i}
              positions={cross(d)}
              pathOptions={{ color: "#fff", weight: 3 }}
              interactive={false}
            />
          ))}
        </>
      )}
      <Marker
        position={ll(at)}
        icon={label(z, circle ? "top" : z.kind === "plane" ? "below" : "")}
        interactive={false}
      />
    </>
  );
}

function Maker({
  ability,
  size,
  width,
  height,
  busy,
  onAdd,
}: {
  ability: string;
  size: number;
  width: number;
  height: number;
  busy: RefObject<boolean>;
  onAdd: (z: Zone) => void;
}) {
  const { kind } = abilityInfo(ability);
  const info = abilityRange(ability);
  const circle = isCircle(kind);
  const fixedSize = info.min === info.max ? info.min : size;
  const map = useMap();
  const [a, setA] = useState<Point | null>(null);
  const [cur, setCur] = useState<Point | null>(null);

  useEffect(() => {
    busy.current = !!a;
    return () => {
      busy.current = false;
    };
  }, [a, busy]);

  useEffect(() => {
    map.doubleClickZoom.disable();
    return () => {
      map.doubleClickZoom.enable();
    };
  }, [map]);

  const endOf = (start: Point, to: Point) => {
    if (fixedSize > 0) {
      const r = fixedSize / (circle ? 2 : 1);
      const d = Math.hypot(to.x - start.x, to.y - start.y);
      const raw = d
        ? {
            x: start.x + ((to.x - start.x) * r) / d,
            y: start.y + ((to.y - start.y) * r) / d,
          }
        : { x: start.x + r, y: start.y };
      return fit(raw, width, height);
    }
    return fit(clampEnd(ability, start, to), width, height);
  };

  useMapEvents({
    click(e) {
      const p = fit(fromLatLng(e.latlng), width, height);
      if (circle && fixedSize > 0) {
        onAdd({
          id: crypto.randomUUID(),
          kind,
          v: ability,
          a: p,
          b: endOf(p, p),
        });
        return;
      }
      if (!a) {
        setA(p);
        setCur(p);
        return;
      }
      onAdd({
        id: crypto.randomUUID(),
        kind,
        v: ability,
        a,
        b: endOf(a, p),
      });
      setA(null);
      setCur(null);
    },
    mousemove(e) {
      if (a) setCur(fit(fromLatLng(e.latlng), width, height));
    },
    contextmenu() {
      setA(null);
      setCur(null);
    },
  });

  if (!a || !cur) return null;
  return (
    <Shape
      z={{
        id: "new",
        kind,
        v: ability,
        a,
        b: endOf(a, cur),
      }}
      preview
      tool="cmd"
    />
  );
}

type Props = {
  zones: Zone[];
  tool: ToolId;
  ability: string;
  size: number;
  width: number;
  height: number;
  onAdd: (z: Zone) => void;
  onRemove: (id: string) => void;
};

export default function CmdZones({
  zones,
  tool,
  ability,
  size,
  width,
  height,
  onAdd,
  onRemove,
}: Props) {
  const busy = useRef(false);
  return (
    <>
      {zones
        .filter((z): z is CmdZone => !isFire(z))
        .map((z) => (
          <Shape key={z.id} z={z} tool={tool} onRemove={onRemove} busy={busy} />
        ))}
      {tool === "cmd" && ability && (
        <Maker
          key={ability}
          ability={ability}
          size={size}
          width={width}
          height={height}
          busy={busy}
          onAdd={onAdd}
        />
      )}
    </>
  );
}
