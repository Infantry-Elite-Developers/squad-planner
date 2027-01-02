import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Marker, Polygon, Polyline, useMap, useMapEvents } from "react-leaflet";
import { divIcon, type DivIcon, type LeafletEventHandlerFnMap } from "leaflet";
import { ctrlTap, suppressNextClick } from "../dom";
import { isFire, type FireMode, type FireZone, type Zone } from "../cmd";
import { tr } from "../i18n";
import { fromLatLng, toLatLng, type Point } from "../map/coords";
import { draws, type ToolId } from "../tools";
import { TOUCH } from "../touch";

const ORANGE = "#ff8a1f";
const ROCKET = "#f0506e";
const MIN_R = 10;
const MAX_R = 1500;
const MAX_SPREAD = 600;
const MAX_PTS = 16;
const MIN_GAP = 5;
const HALF = 20;
const ARC = 24;
const CORNERS = 8;
const SMOOTH = 6;
const HATCH = 22;
const ll = (p: Point) => toLatLng(p.x, p.y);
const fit = (p: Point, w: number, h: number): Point => ({
  x: Math.min(Math.max(p.x, 0), w - 1),
  y: Math.min(Math.max(p.y, 0), h - 1),
});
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

function tidy(pts: Point[]) {
  const near = pts.map((p, i) => {
    const o = center(pts.filter((_, k) => k !== i));
    return dist(o, p) > MAX_SPREAD ? at(o, MAX_SPREAD, deg(o, p)) : p;
  });
  const c = center(near);
  const kept = near.sort((p, q) => deg(c, p) - deg(c, q));
  const out: Point[] = [];
  for (const p of kept) if (!out.length || dist(out[out.length - 1], p) >= MIN_GAP) out.push(p);
  if (out.length > 3 && dist(out[0], out[out.length - 1]) < MIN_GAP) out.pop();
  return out.length >= 3 ? out : kept;
}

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
        0.5 *
        (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  return out;
}

function hatch(poly: Point[], k = 1) {
  const rot = (p: Point, s: number) => ({
    x: (p.x + s * p.y) / Math.SQRT2,
    y: (p.y - s * p.x) / Math.SQRT2,
  });
  const r = poly.map((p) => rot(p, k));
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
      lines.push([rot({ x: xs[i], y }, -k), rot({ x: xs[i + 1], y }, -k)]);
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

export const fireOutline = (z: FireZone) => (z.kind === "sector" ? sector(z) : smooth(corners(z)));

const span = (pts: Point[]) => Math.max(...pts.flatMap((p) => pts.map((q) => dist(p, q))));

const labels = new Map<string, DivIcon>();
const label = (s: string, cls = "", c?: string) => {
  const key = `${s}|${cls}|${c}`;
  if (!labels.has(key))
    labels.set(
      key,
      divIcon({
        className: `fire-label ${cls}`,
        html: c ? `<div style="background:${c}">${s}</div>` : `<div>${s}</div>`,
        iconSize: [0, 0],
      }),
    );
  return labels.get(key)!;
};

const knob = divIcon({ className: "fire-knob", iconSize: [12, 12] });
const mid = divIcon({ className: "fire-knob mid", iconSize: [11, 11] });

type ShapeProps = {
  z: FireZone;
  tool: ToolId;
  width: number;
  height: number;
  preview?: boolean;
  onEdit?: (z: FireZone) => void;
  onRemove?: (id: string) => void;
  busy?: RefObject<boolean>;
};

function Shape({ z: saved, tool, width, height, preview, onEdit, onRemove, busy }: ShapeProps) {
  const [drag, setDrag] = useState<FireZone | null>(null);
  const [hot, setHot] = useState(false);
  const away = useRef(0);
  const tap = useRef<Event | null>(null);
  const z = drag ?? saved;
  const rocket = z.kind === "fire" && z.v === "rocket";
  const tone = z.c ?? (rocket ? ROCKET : ORANGE);
  const spots = useMemo(() => {
    if (saved.kind === "sector") {
      const r = dist(saved.a, saved.b);
      const d = deg(saved.a, saved.b);
      return {
        c: ll(saved.a),
        b: ll(saved.b),
        w: ll(at(saved.a, r, d + half(saved))),
        p: [],
        m: [],
      };
    }
    const pts = corners(saved);
    return {
      c: ll(center(pts)),
      b: ll(saved.b),
      w: ll(saved.b),
      p: pts.map(ll),
      m: pts.map((p, i) => {
        const q = pts[(i + 1) % pts.length];
        return ll({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
      }),
    };
  }, [saved]);
  const opts = {
    color: tone,
    weight: 2,
    dashArray: "6 4",
    fillColor: tone,
    fillOpacity: preview ? 0.06 : 0.1,
  };
  const near = () => {
    clearTimeout(away.current);
    setHot(true);
  };
  const leave = () => {
    clearTimeout(away.current);
    away.current = window.setTimeout(() => setHot(false), 300);
  };
  useEffect(() => () => clearTimeout(away.current), []);
  useMapEvents({
    click: (e) => {
      if (e.originalEvent !== tap.current) setHot(false);
    },
  });
  const on: LeafletEventHandlerFnMap | undefined =
    preview || !onRemove
      ? undefined
      : {
          click: (e) => {
            if (tool === "eraser") onRemove(z.id);
            else if (TOUCH) {
              tap.current = e.originalEvent;
              near();
            }
          },
          contextmenu: (e) => {
            if (ctrlTap(e.originalEvent) || busy?.current) return;
            if (!draws(tool) || tool === "fire") onRemove(z.id);
          },
          mouseover: near,
          mouseout: leave,
        };
  const edit = !preview && !!onEdit && (tool === "fire" || tool === "pan") && (hot || !!drag);
  const handle = (
    key: string,
    pos: ReturnType<typeof ll>,
    move: (p: Point) => FireZone,
    icon = knob,
    drop?: () => FireZone | null,
  ) => (
    <Marker
      key={key}
      position={pos}
      icon={icon}
      draggable
      zIndexOffset={1000}
      bubblingMouseEvents={false}
      eventHandlers={{
        mouseover: near,
        mouseout: leave,
        drag: (e) => setDrag(move(fit(fromLatLng(e.target.getLatLng()), width, height))),
        dragend: (e) => {
          suppressNextClick();
          onEdit!(move(fit(fromLatLng(e.target.getLatLng()), width, height)));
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
    const shift = (p: Point) => {
      const dx = p.x - saved.a.x;
      const dy = p.y - saved.a.y;
      return {
        ...saved,
        a: fit(p, width, height),
        b: fit({ x: saved.b.x + dx, y: saved.b.y + dy }, width, height),
      };
    };
    const reach = (p: Point) => ({
      ...saved,
      b: fit(clamp(saved.a, p), width, height),
    });
    const widen = (p: Point) => {
      const w = Math.abs(((deg(saved.a, p) - deg(saved.a, saved.b) + 540) % 360) - 180);
      return { ...saved, w: Math.round(Math.min(Math.max(w, 2), 90)) };
    };
    return (
      <>
        <Polygon
          positions={fireOutline(z).map(ll)}
          pathOptions={{ ...opts, fillOpacity: preview ? 0.12 : 0.22 }}
          interactive={!preview}
          eventHandlers={on}
        />
        <Marker
          position={ll(at(z.a, r * 0.3, d))}
          icon={label(tr("Сектор {r} м", { r: Math.round(r) }), "", z.c)}
          interactive={false}
        />
        {edit && handle("a", spots.c, shift)}
        {edit && handle("b", spots.b, reach)}
        {edit && handle("w", spots.w, widen)}
      </>
    );
  }

  const pts = corners(z);
  const shape = smooth(pts);
  const top = shape.reduce((m, p) => (p.y < m.y ? p : m), shape[0]);
  const base = corners(saved);
  const corner = (i: number) => (p: Point) => ({
    ...saved,
    pts: tidy(base.map((q, k) => (k === i ? p : q))).map((q) => fit(q, width, height)),
  });
  const insert = (i: number) => (p: Point) => ({
    ...saved,
    pts: tidy([...base.slice(0, i + 1), p, ...base.slice(i + 1)]).map((q) => fit(q, width, height)),
  });
  const remove = (i: number) => () =>
    base.length > 3 ? { ...saved, pts: base.filter((_, k) => k !== i) } : null;
  const move = (p: Point) => {
    const o = center(base);
    return {
      ...saved,
      pts: base.map((q) => fit({ x: q.x + p.x - o.x, y: q.y + p.y - o.y }, width, height)),
    };
  };
  return (
    <>
      <Polygon
        positions={shape.map(ll)}
        pathOptions={opts}
        interactive={!preview}
        eventHandlers={on}
      />
      <Polyline
        positions={[...hatch(shape), ...(rocket ? hatch(shape, -1) : [])].map((l) => l.map(ll))}
        pathOptions={{
          color: tone,
          weight: 1.5,
          opacity: preview ? 0.5 : 0.85,
        }}
        interactive={false}
      />
      <Marker
        position={ll(top)}
        icon={label(
          tr(rocket ? "Ракеты {d} м" : "Миномёты {d} м", {
            d: Math.round(span(shape)),
          }),
          rocket ? "up rocket" : "up",
          z.c,
        )}
        interactive={false}
      />
      {edit && handle("c", spots.c, move)}
      {edit && spots.p.map((p, i) => handle(`p${i}`, p, corner(i), knob, remove(i)))}
      {edit && base.length < MAX_PTS && spots.m.map((p, i) => handle(`m${i}`, p, insert(i), mid))}
    </>
  );
}

function Maker({
  mode,
  color,
  size,
  angle,
  width,
  height,
  busy,
  onAdd,
}: {
  mode: FireMode;
  color?: string;
  size: number;
  angle: number;
  width: number;
  height: number;
  busy: RefObject<boolean>;
  onAdd: (z: Zone) => void;
}) {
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

  const reach = (start: Point, to: Point) => {
    if (size > 0) {
      const r = mode === "sector" ? size : size / 2;
      const d = dist(start, to);
      return fit(at(start, r, d ? deg(start, to) : 0), width, height);
    }
    return fit(clamp(start, to), width, height);
  };

  const make = (a: Point, p: Point, id: string): FireZone => {
    const b = reach(a, p);
    const c = color ? { c: color } : {};
    return mode === "sector"
      ? { id, kind: "sector", a, b, w: angle, ...c }
      : {
          id,
          kind: "fire",
          v: mode,
          a,
          b,
          pts: circle(a, dist(a, b)).map((q) => fit(q, width, height)),
          ...c,
        };
  };

  useMapEvents({
    click(e) {
      const p = fit(fromLatLng(e.latlng), width, height);
      if (mode !== "sector" && size > 0) {
        onAdd(make(p, p, crypto.randomUUID()));
        return;
      }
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
      if (a) setCur(fit(fromLatLng(e.latlng), width, height));
    },
    contextmenu() {
      setA(null);
      setCur(null);
    },
  });

  if (!a || !cur) return null;
  return <Shape z={make(a, cur, "new")} tool="fire" width={width} height={height} preview />;
}

type Props = {
  zones: Zone[];
  tool: ToolId;
  mode: FireMode;
  color?: string;
  size: number;
  angle: number;
  width: number;
  height: number;
  onAdd: (z: Zone) => void;
  onEdit: (z: Zone) => void;
  onRemove: (id: string) => void;
};

export default function FireZones({
  zones,
  tool,
  mode,
  color,
  size,
  angle,
  width,
  height,
  onAdd,
  onEdit,
  onRemove,
}: Props) {
  const busy = useRef(false);
  return (
    <>
      {zones.filter(isFire).map((z) => (
        <Shape
          key={z.id}
          z={z}
          tool={tool}
          width={width}
          height={height}
          onEdit={onEdit}
          onRemove={onRemove}
          busy={busy}
        />
      ))}
      {tool === "fire" && (
        <Maker
          key={mode}
          mode={mode}
          color={color}
          size={size}
          angle={angle}
          width={width}
          height={height}
          busy={busy}
          onAdd={onAdd}
        />
      )}
    </>
  );
}
