import { useEffect, useState } from "react";
import { Circle, Marker, Polygon, useMap, useMapEvents } from "react-leaflet";
import { divIcon, type DivIcon, type LeafletEventHandlerFnMap } from "leaflet";
import { suppressNextClick } from "../dom";
import { isFire, type FireKind, type FireZone, type Zone } from "../cmd";
import { tr } from "../i18n";
import { fromLatLng, toLatLng, type Point } from "../map/coords";
import type { ToolId } from "../tools";

const ORANGE = "#ff8a1f";
const MIN_R = 10;
const MAX_R = 1500;
const HALF = 20;
const ARC = 24;
const ll = (p: Point) => toLatLng(p.x, p.y);
const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const deg = (a: Point, b: Point) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
const at = (a: Point, r: number, d: number) => ({
  x: a.x + r * Math.cos((d * Math.PI) / 180),
  y: a.y + r * Math.sin((d * Math.PI) / 180),
});

function clamp(a: Point, b: Point) {
  const r = Math.round(Math.min(Math.max(dist(a, b), MIN_R), MAX_R) / 5) * 5;
  return at(a, r, deg(a, b));
}

const half = (z: FireZone) => z.w ?? HALF;

function sector(z: FireZone) {
  const r = dist(z.a, z.b);
  const d = deg(z.a, z.b);
  const w = half(z);
  const arc = Array.from({ length: ARC + 1 }, (_, i) => at(z.a, r, d - w + (2 * w * i) / ARC));
  return [z.a, ...arc].map(ll);
}

const text = (z: FireZone) => {
  const r = Math.round(dist(z.a, z.b));
  return z.kind === "fire"
    ? tr("Огонь {d} м", { d: r * 2 })
    : tr("Сектор {r} м, {a}°", { r, a: Math.round(half(z) * 2) });
};

const labels = new Map<string, DivIcon>();
const label = (s: string) => {
  if (!labels.has(s))
    labels.set(s, divIcon({ className: "fire-label", html: `<div>${s}</div>`, iconSize: [0, 0] }));
  return labels.get(s)!;
};

const knob = divIcon({ className: "fire-knob", iconSize: [12, 12] });

type ShapeProps = {
  z: FireZone;
  tool: ToolId;
  preview?: boolean;
  onEdit?: (z: FireZone) => void;
  onRemove?: (id: string) => void;
};

function Shape({ z: saved, tool, preview, onEdit, onRemove }: ShapeProps) {
  const [drag, setDrag] = useState<FireZone | null>(null);
  const z = drag ?? saved;
  const r = dist(z.a, z.b);
  const d = deg(z.a, z.b);
  const opts = {
    color: ORANGE,
    weight: 2,
    dashArray: "6 4",
    fillColor: ORANGE,
    fillOpacity: preview ? 0.12 : 0.22,
  };
  const on: LeafletEventHandlerFnMap | undefined =
    preview || !onRemove
      ? undefined
      : {
          click: () => {
            if (tool === "eraser") onRemove(z.id);
          },
          contextmenu: () => onRemove(z.id),
        };
  const edit = !preview && !!onEdit && (tool === "fire" || tool === "pan");
  const handle = (pos: Point, move: (p: Point) => FireZone, key: string) => (
    <Marker
      key={key}
      position={ll(pos)}
      icon={knob}
      draggable
      eventHandlers={{
        drag: (e) => setDrag(move(fromLatLng(e.target.getLatLng()))),
        dragend: (e) => {
          suppressNextClick();
          onEdit!(move(fromLatLng(e.target.getLatLng())));
          setDrag(null);
        },
      }}
    />
  );
  const shift = (p: Point) => ({
    ...saved,
    a: p,
    b: { x: p.x + saved.b.x - saved.a.x, y: p.y + saved.b.y - saved.a.y },
  });
  const reach = (p: Point) => ({ ...saved, b: clamp(saved.a, p) });
  const widen = (p: Point) => {
    const w = Math.abs(((deg(saved.a, p) - deg(saved.a, saved.b) + 540) % 360) - 180);
    return { ...saved, w: Math.round(Math.min(Math.max(w, 2), 90)) };
  };
  const tag = z.kind === "fire" ? at(z.a, r, -90) : at(z.a, r * 0.3, d);

  return (
    <>
      {z.kind === "fire" ? (
        <Circle center={ll(z.a)} radius={r} pathOptions={opts} interactive={!preview} eventHandlers={on} />
      ) : (
        <Polygon positions={sector(z)} pathOptions={opts} interactive={!preview} eventHandlers={on} />
      )}
      <Marker position={ll(tag)} icon={label(text(z))} interactive={false} />
      {edit && handle(z.a, shift, "a")}
      {edit && handle(z.b, reach, "b")}
      {edit && z.kind === "sector" && handle(at(z.a, r, d + half(z)), widen, "w")}
    </>
  );
}

function Maker({ kind, onAdd }: { kind: FireKind; onAdd: (z: Zone) => void }) {
  const map = useMap();
  const [a, setA] = useState<Point | null>(null);
  const [cur, setCur] = useState<Point | null>(null);

  useEffect(() => {
    map.doubleClickZoom.disable();
    return () => {
      map.doubleClickZoom.enable();
    };
  }, [map]);

  useMapEvents({
    click(e) {
      const p = fromLatLng(e.latlng);
      if (!a) {
        setA(p);
        setCur(p);
        return;
      }
      onAdd({ id: crypto.randomUUID(), kind, a, b: clamp(a, p), ...(kind === "sector" ? { w: HALF } : {}) });
      setA(null);
      setCur(null);
    },
    mousemove(e) {
      if (a) setCur(fromLatLng(e.latlng));
    },
    contextmenu() {
      setA(null);
      setCur(null);
    },
  });

  if (!a || !cur) return null;
  return <Shape z={{ id: "new", kind, a, b: clamp(a, cur) }} tool="fire" preview />;
}

type Props = {
  zones: Zone[];
  tool: ToolId;
  kind: FireKind;
  onAdd: (z: Zone) => void;
  onEdit: (z: Zone) => void;
  onRemove: (id: string) => void;
};

export default function FireZones({ zones, tool, kind, onAdd, onEdit, onRemove }: Props) {
  return (
    <>
      {zones.filter(isFire).map((z) => (
        <Shape key={z.id} z={z} tool={tool} onEdit={onEdit} onRemove={onRemove} />
      ))}
      {tool === "fire" && <Maker key={kind} kind={kind} onAdd={onAdd} />}
    </>
  );
}
