import { useEffect, useState } from "react";
import { Marker, Polygon, Polyline, useMap, useMapEvents } from "react-leaflet";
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
const CORNERS = 8;
const SMOOTH = 6;
const HATCH = 22;
const ll = (p: Point) => toLatLng(p.x, p.y);
const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const deg = (a: Point, b: Point) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
const at = (a: Point, r: number, d: number) => ({
  x: a.x + r * Math.cos((d * Math.PI) / 180),
  y: a.y + r * Math.sin((d * Math.PI) / 180),
});
const center = (pts: Point[]) => ({
  x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
  y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
});

function clamp(a: Point, b: Point) {
  const r = Math.round(Math.min(Math.max(dist(a, b), MIN_R), MAX_R) / 5) * 5;
  return at(a, r, deg(a, b));
}

const circle = (a: Point, r: number) =>
  Array.from({ length: CORNERS }, (_, i) => at(a, r, (360 * i) / CORNERS - 90));

const corners = (z: FireZone) => z.pts ?? circle(z.a, dist(z.a, z.b));

function smooth(pts: Point[]) {
  const n = pts.length;
  const out: Point[] = [];
  for (let i = 0; i < n; ++i) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < SMOOTH; ++k) {
      const t = k / SMOOTH;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  return out;
}

function hatch(poly: Point[]) {
  const rot = (p: Point, s: number) => ({ x: (p.x + s * p.y) / Math.SQRT2, y: (p.y - s * p.x) / Math.SQRT2 });
  const r = poly.map((p) => rot(p, 1));
  const ys = r.map((p) => p.y);
  const lines: Point[][] = [];
  for (let y = Math.ceil(Math.min(...ys) / HATCH) * HATCH; y < Math.max(...ys); y += HATCH) {
    const xs: number[] = [];
    for (let i = 0; i < r.length; ++i) {
      const a = r[i];
      const b = r[(i + 1) % r.length];
      if (a.y <= y !== b.y <= y) xs.push(a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y));
    }
    xs.sort((m, n) => m - n);
    for (let i = 0; i + 1 < xs.length; i += 2)
      lines.push([rot({ x: xs[i], y }, -1), rot({ x: xs[i + 1], y }, -1)]);
  }
  return lines;
}

const half = (z: FireZone) => z.w ?? HALF;

function sector(z: FireZone) {
  const r = dist(z.a, z.b);
  const d = deg(z.a, z.b);
  const w = half(z);
  const arc = Array.from({ length: ARC + 1 }, (_, i) => at(z.a, r, d - w + (2 * w * i) / ARC));
  return [z.a, ...arc];
}

const span = (pts: Point[]) => Math.max(...pts.flatMap((p) => pts.map((q) => dist(p, q))));

const labels = new Map<string, DivIcon>();
const label = (s: string, up = false) => {
  const key = `${s}${up}`;
  if (!labels.has(key))
    labels.set(
      key,
      divIcon({ className: up ? "fire-label up" : "fire-label", html: `<div>${s}</div>`, iconSize: [0, 0] }),
    );
  return labels.get(key)!;
};

const knob = divIcon({ className: "fire-knob", iconSize: [12, 12] });
const mid = divIcon({ className: "fire-knob mid", iconSize: [9, 9] });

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
  const opts = {
    color: ORANGE,
    weight: 2,
    dashArray: "6 4",
    fillColor: ORANGE,
    fillOpacity: preview ? 0.06 : 0.1,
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
  const handle = (
    key: string,
    pos: Point,
    move: (p: Point) => FireZone,
    icon = knob,
    drop?: () => FireZone | null,
  ) => (
    <Marker
      key={key}
      position={ll(pos)}
      icon={icon}
      draggable
      bubblingMouseEvents={false}
      eventHandlers={{
        drag: (e) => setDrag(move(fromLatLng(e.target.getLatLng()))),
        dragend: (e) => {
          suppressNextClick();
          onEdit!(move(fromLatLng(e.target.getLatLng())));
          setDrag(null);
        },
        contextmenu: () => {
          const next = drop?.();
          if (next) onEdit!(next);
        },
      }}
    />
  );

  if (z.kind === "sector") {
    const r = dist(z.a, z.b);
    const d = deg(z.a, z.b);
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
    return (
      <>
        <Polygon
          positions={sector(z).map(ll)}
          pathOptions={{ ...opts, fillOpacity: preview ? 0.12 : 0.22 }}
          interactive={!preview}
          eventHandlers={on}
        />
        <Marker
          position={ll(at(z.a, r * 0.3, d))}
          icon={label(tr("Сектор {r} м", { r: Math.round(r) }))}
          interactive={false}
        />
        {edit && handle("a", z.a, shift)}
        {edit && handle("b", z.b, reach)}
        {edit && handle("w", at(z.a, r, d + half(z)), widen)}
      </>
    );
  }

  const pts = corners(z);
  const shape = smooth(pts);
  const top = shape.reduce((m, p) => (p.y < m.y ? p : m), shape[0]);
  const base = corners(saved);
  const corner = (i: number) => (p: Point) => ({
    ...saved,
    pts: base.map((q, k) => (k === i ? p : q)),
  });
  const insert = (i: number) => (p: Point) => ({
    ...saved,
    pts: [...base.slice(0, i + 1), p, ...base.slice(i + 1)],
  });
  const remove = (i: number) => () =>
    base.length > 3 ? { ...saved, pts: base.filter((_, k) => k !== i) } : null;
  const move = (p: Point) => {
    const o = center(base);
    return { ...saved, pts: base.map((q) => ({ x: q.x + p.x - o.x, y: q.y + p.y - o.y })) };
  };
  return (
    <>
      <Polygon positions={shape.map(ll)} pathOptions={opts} interactive={!preview} eventHandlers={on} />
      <Polyline
        positions={hatch(shape).map((l) => l.map(ll))}
        pathOptions={{ color: ORANGE, weight: 1.5, opacity: preview ? 0.5 : 0.85 }}
        interactive={false}
      />
      <Marker
        position={ll(top)}
        icon={label(tr("Обстрел {d} м", { d: Math.round(span(shape)) }), true)}
        interactive={false}
      />
      {edit && handle("c", center(pts), move)}
      {edit && pts.map((p, i) => handle(`p${i}`, p, corner(i), knob, remove(i)))}
      {edit &&
        pts.map((p, i) => {
          const q = pts[(i + 1) % pts.length];
          return handle(`m${i}`, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, insert(i), mid);
        })}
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

  const make = (a: Point, p: Point, id: string): FireZone => {
    const b = clamp(a, p);
    return kind === "sector"
      ? { id, kind, a, b, w: HALF }
      : { id, kind, a, b, pts: circle(a, dist(a, b)) };
  };

  useMapEvents({
    click(e) {
      const p = fromLatLng(e.latlng);
      if (!a) {
        setA(p);
        setCur(p);
        return;
      }
      onAdd(make(a, p, crypto.randomUUID()));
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
  return <Shape z={make(a, cur, "new")} tool="fire" preview />;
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
