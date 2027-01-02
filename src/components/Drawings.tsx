import { tr } from "../i18n";
import { useScale } from "../scale";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Marker, Polygon, Polyline, Popup, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { divIcon, DomEvent, LineUtil, point, type LeafletMouseEvent } from "leaflet";
import { ctrlTap, suppressNextClick } from "../dom";
import { TrashIcon } from "./Icons";
import { endPreview, onPreview, preview } from "../drag";
import { fromLatLng, toLatLng, type Point } from "../map/coords";
import { sideInfo, type Side } from "../objects";
import { draws, type ToolId } from "../tools";
import {
  flipStops,
  fmtLen,
  lineMoves,
  pathLen,
  routeEta,
  type DrawKind,
  type Drawing,
  type Stroke,
} from "../drawings";
import { fmtTime, moveInfo, MOVES, type MoveClass } from "../speeds";
import { TOUCH } from "../touch";
import { toggleMove } from "./LineSpeed";
import { useSim } from "../sim";
import { bends, curve, strike } from "../strike";
const clamp = (p: Point, w: number, h: number): Point => ({
  x: Math.min(Math.max(p.x, 0), w - 1),
  y: Math.min(Math.max(p.y, 0), h - 1),
});
const ll = (pts: Point[]) => pts.map((p) => toLatLng(p.x, p.y));

const headIcon = (a: Point, b: Point, color: string) => {
  const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  return divIcon({
    className: "arrow-head",
    html: `<div style="transform: rotate(${deg}deg); border-left-color: ${color}"></div>`,
    iconSize: [20, 20],
  });
};

const DIM = 0.45;
const HEAD = 7;
const cut = (pts: Point[], by: number) => {
  const [a, b] = pts.slice(-2);
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const k = Math.max(0.1, 1 - by / (len || 1));
  return [...pts.slice(0, -1), { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }];
};

const PAUSE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z" /></svg>`;

const textIcon = (cls: string, text: string) =>
  divIcon({ className: cls, html: `<span>${text}</span>`, iconSize: [0, 0] });

const etaText = (
  pts: Point[],
  mvs: MoveClass[],
  wait = 0,
  mount = true,
  mapK = 1,
  stops?: Record<number, number>,
) => {
  const rows = mvs.map(
    (m) => `${moveInfo(m).short} ${fmtTime(routeEta(pts, m, mount, mapK, stops))}`,
  );
  if (wait) {
    if (rows.length === 1) rows[0] += ` · ${tr("старт")} +${fmtTime(wait)}`;
    else rows.push(`${tr("старт")} +${fmtTime(wait)}`);
  }
  return rows.join("<br>");
};

function EtaLabel({
  p,
  pts,
  mvs,
  wait,
  stops,
}: {
  p: Point;
  pts: Point[];
  mvs: MoveClass[];
  wait: number;
  stops?: Record<number, number>;
}) {
  const { mount, mapK } = useSim();
  const icon = useMemo(
    () => textIcon("draw-eta", etaText(pts, mvs, wait, mount, mapK, stops)),
    [pts, mvs, wait, mount, mapK, stops],
  );
  return <Marker position={toLatLng(p.x, p.y)} icon={icon} interactive={false} />;
}

function EtaTooltip({
  pts,
  mvs,
  stops,
}: {
  pts: Point[];
  mvs: MoveClass[];
  stops?: Record<number, number>;
}) {
  const { mount, mapK } = useSim();
  return (
    <div className="eta-tip">
      <b>{fmtLen(pathLen(pts))}</b>
      {MOVES.map((m) => (
        <div key={m.id} className={mvs.includes(m.id) ? "on" : ""}>
          <span>{m.short}</span>
          <span>{fmtTime(routeEta(pts, m.id, mount, mapK, stops))}</span>
        </div>
      ))}
    </div>
  );
}

const WAITS = [0, 10, 20, 30, 60];
const STOPS = [0, 15, 30, 60, 120];
type Tf = { dx: number; dy: number; a: number };

const VX = divIcon({ className: "vx", iconSize: [12, 12] });
const MID = divIcon({ className: "vx mid", iconSize: [10, 10] });

const mid = (pts: Point[]) => {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: (Math.min(...ys) + Math.max(...ys)) / 2,
  };
};

const xform = (pts: Point[], { dx, dy, a }: Tf) => {
  const c = mid(pts);
  const r = (a * Math.PI) / 180;
  const [cs, sn] = [Math.cos(r), Math.sin(r)];
  return pts.map((p) => ({
    x: c.x + (p.x - c.x) * cs - (p.y - c.y) * sn + dx,
    y: c.y + (p.x - c.x) * sn + (p.y - c.y) * cs + dy,
  }));
};

type LineProps = {
  d: Drawing;
  tool: ToolId;
  on: boolean;
  width: number;
  height: number;
  onRemove: (id: string) => void;
  onEdit: (id: string, patch: Partial<Drawing>) => void;
  onSelect: (ids: string[], add: boolean) => void;
  onMove: (id: string, dx: number, dy: number) => void;
  dragIds: (id: string) => string[];
  tint?: string;
  dim: boolean;
};

function Line({
  d,
  tool,
  on,
  width,
  height,
  onRemove,
  onEdit,
  onSelect,
  onMove,
  dragIds,
  tint,
  dim,
}: LineProps) {
  const map = useMap();
  const [tf, setTf] = useState<Tf | null>(null);
  const [far, setFar] = useState<{
    dx: number;
    dy: number;
    by: number;
    of: Point[];
  } | null>(null);
  const follow = useRef(false);
  useEffect(
    () =>
      onPreview(map, ({ ids, src, dx, dy, by }) => {
        if (by) {
          if (ids.includes(d.id)) setFar({ dx, dy, by, of: d.pts });
          else setFar((f) => (f?.by === by ? null : f));
          return;
        }
        if (src === d.id) return;
        if (ids.includes(d.id)) {
          follow.current = true;
          setTf({ dx, dy, a: 0 });
        } else if (follow.current) {
          follow.current = false;
          setTf(null);
        }
      }),
    [map, d.id, d.pts],
  );
  const [vx, setVx] = useState<{ i: number; p: Point } | null>(null);
  const moved = tf ?? (far?.of === d.pts ? { dx: far.dx, dy: far.dy, a: 0 } : null);
  const base = moved ? xform(d.pts, moved) : d.pts;
  const pts = !vx
    ? base
    : vx.i < 0
      ? [...base.slice(0, -vx.i), vx.p, ...base.slice(-vx.i)]
      : base.map((p, k) => (k === vx.i ? vx.p : p));
  const color = tint ?? d.color ?? sideInfo(d.side).color;
  const hit = d.kind === "strike";
  const scale = useScale(map);
  const free = d.kind === "brush";
  const weight = d.width ?? 3.5;
  const pos = ll(hit ? curve(pts) : pts);
  const n = pts.length;
  const fade = dim ? DIM : 1;
  const trail = dim && !hit && !free && n > 1 ? ll(cut(pts, (HEAD + weight / 2) / scale)) : pos;
  const grab = (e: LeafletMouseEvent) => {
    const ev0 = e.originalEvent;
    if (tool !== "pan" || ev0.button !== 0 || ev0.ctrlKey || TOUCH) return;
    ev0.stopPropagation();
    map.dragging.disable();
    const rot = ev0.shiftKey;
    const s = fromLatLng(e.latlng);
    const c = mid(d.pts);
    const a0 = Math.atan2(s.y - c.y, s.x - c.x);
    let cur: Tf = { dx: 0, dy: 0, a: 0 };
    let moved = false;
    const move = (ev: MouseEvent) => {
      if (!moved && Math.hypot(ev.clientX - ev0.clientX, ev.clientY - ev0.clientY) < 4) return;
      moved = true;
      const p = fromLatLng(map.mouseEventToLatLng(ev));
      cur = rot
        ? {
            dx: 0,
            dy: 0,
            a: ((Math.atan2(p.y - c.y, p.x - c.x) - a0) * 180) / Math.PI,
          }
        : { dx: p.x - s.x, dy: p.y - s.y, a: 0 };
      setTf(cur);
      if (!rot) preview(map, { ids: dragIds(d.id), src: d.id, dx: cur.dx, dy: cur.dy });
    };
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      map.dragging.enable();
      setTf(null);
      endPreview(map);
      if (!moved) return;
      suppressNextClick();
      if (rot)
        onEdit(d.id, {
          pts: xform(d.pts, cur).map((q) => clamp(q, width, height)),
        });
      else onMove(d.id, cur.dx, cur.dy);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };
  const mvs = lineMoves(d);
  const wait = d.wait ?? 0;
  const setWait = (w: number) => onEdit(d.id, { wait: Math.max(0, Math.round(w) || 0) });
  const setStop = (i: number, sec: number) => {
    const v = Math.max(0, Math.round(sec) || 0);
    const next = { ...(d.stops ?? {}) };
    if (v > 0) next[i] = v;
    else delete next[i];
    onEdit(d.id, { stops: Object.keys(next).length ? next : undefined });
  };
  const knobs = !free && ((tool === "pan" && on && !tf) || (hit && tool === "strike"));
  const spots = useMemo(
    () => ({
      c: base.map((p) => toLatLng(p.x, p.y)),
      m: hit ? ll(bends(base)) : [],
    }),
    [base, hit],
  );
  const body = hit ? ll(strike(pts, scale)) : [];
  const Hit = hit ? Polygon : Polyline;
  const live = !dim && !draws(tool) && tool !== "place" && tool !== "calc";
  const bend = (i: number, q: Point) => [...d.pts.slice(0, i), q, ...d.pts.slice(i)];
  return (
    <>
      {hit && (
        <Polygon
          positions={body}
          interactive={false}
          pathOptions={{
            color: on ? "#d4a73a" : "#111",
            weight: on ? 3 : 1.5,
            opacity: 0.85 * fade,
            fillColor: color,
            fillOpacity: 0.55 * fade,
          }}
        />
      )}
      {!hit && (
        <>
          <Polyline
            positions={trail}
            interactive={false}
            pathOptions={{
              color: on ? "#d4a73a" : "#000",
              weight: on ? weight + 5.5 : weight + 2.5,
              opacity: (on ? 0.8 : 0.35) * fade,
              lineCap: "round",
              lineJoin: "round",
            }}
          />
          <Polyline
            positions={trail}
            interactive={false}
            pathOptions={{
              color,
              weight,
              opacity: 0.95 * fade,
              lineCap: "round",
              lineJoin: "round",
              dashArray: d.kind === "route" ? "10 8" : undefined,
            }}
          />
        </>
      )}
      <Hit
        positions={hit ? body : pos}
        bubblingMouseEvents={false}
        pathOptions={{
          interactive: live,
          color: "#000",
          weight: TOUCH ? Math.max(28, weight + 16) : Math.max(16, weight + 10),
          opacity: 0,
          fill: hit,
          fillOpacity: 0,
        }}
        eventHandlers={{
          mousedown: grab,
          click: (e) => {
            if (tool === "eraser") return onRemove(d.id);
            const ctrl = e.originalEvent.ctrlKey;
            if (tool === "select" || ctrl) {
              e.target.closePopup();
              onSelect([d.id], ctrl || tool === "select");
            } else if (tool === "pan") onSelect([d.id], false);
          },
          contextmenu: (e) => (ctrlTap(e.originalEvent) ? onSelect([d.id], true) : onRemove(d.id)),
        }}
      >
        {!hit && !free && (
          <Tooltip sticky>
            <EtaTooltip pts={pts} mvs={mvs} stops={d.stops} />
          </Tooltip>
        )}
        {tool === "pan" && hit && (
          <Popup>
            <div className="line-pop">
              <button className="flip" onClick={() => onEdit(d.id, { pts: [...d.pts].reverse() })}>
                ⇄ {tr("Развернуть направление")}
              </button>
              <button className="pop-del ic-red" onClick={() => onRemove(d.id)}>
                <TrashIcon />
                {tr("Удалить")}
              </button>
            </div>
          </Popup>
        )}
        {tool === "pan" && !hit && !free && (
          <Popup>
            <div className="line-pop">
              <button
                className="flip"
                onClick={() =>
                  onEdit(d.id, {
                    pts: [...d.pts].reverse(),
                    stops: flipStops(d.stops, d.pts.length),
                  })
                }
              >
                ⇄ {tr("Развернуть направление")}
              </button>
              <b>{tr("Техника")}</b>
              <div className="mv-list">
                <button
                  className={mvs.length ? "" : "on"}
                  onClick={() => onEdit(d.id, { mv: undefined, mvs: undefined })}
                >
                  {tr("Нет")}
                </button>
                {MOVES.map((m) => (
                  <button
                    key={m.id}
                    className={mvs.includes(m.id) ? "on" : ""}
                    title={m.name}
                    onClick={() => {
                      const next = toggleMove(mvs, m.id);
                      onEdit(d.id, {
                        mv: next[0],
                        mvs: next.length > 1 ? next : undefined,
                      });
                    }}
                  >
                    {m.short}
                  </button>
                ))}
              </div>
              {mvs.length > 0 && <b>{tr("Задержка старта")}</b>}
              <div className="waits" hidden={!mvs.length}>
                {WAITS.map((w) => (
                  <button key={w} className={w === wait ? "on" : ""} onClick={() => setWait(w)}>
                    {w ? `${w} ${tr("с")}` : tr("нет")}
                  </button>
                ))}
              </div>
              <label hidden={!mvs.length}>
                {tr("Своя, с")}
                <input
                  type="number"
                  min={0}
                  step={5}
                  value={wait}
                  onChange={(e) => setWait(+e.target.value)}
                />
              </label>
              <button className="pop-del ic-red" onClick={() => onRemove(d.id)}>
                <TrashIcon />
                {tr("Удалить")}
              </button>
            </div>
          </Popup>
        )}
      </Hit>
      {n > 1 && !hit && !free && (
        <>
          <Marker
            position={pos[n - 1]}
            icon={headIcon(pts[n - 2], pts[n - 1], color)}
            interactive={false}
          />
          {mvs.length > 0 && (
            <EtaLabel p={pts[n - 1]} pts={pts} mvs={mvs} wait={wait} stops={d.stops} />
          )}
          {d.kind === "route" &&
            pts.map((p, i) => {
              const s = i > 0 && i < n - 1 ? (d.stops?.[i] ?? 0) : 0;
              return s > 0 ? (
                <Marker
                  key={`s${i}`}
                  position={toLatLng(p.x, p.y)}
                  icon={textIcon("draw-eta", `${PAUSE}${fmtTime(s)}`)}
                  interactive={false}
                />
              ) : null;
            })}
        </>
      )}
      {knobs &&
        hit &&
        spots.m.map((p, i) => (
          <Marker
            key={`m${i}`}
            position={p}
            icon={MID}
            draggable
            zIndexOffset={590}
            bubblingMouseEvents={false}
            title={tr("Потяни, чтобы изогнуть")}
            eventHandlers={{
              drag: (e) =>
                setVx({
                  i: -1 - i,
                  p: clamp(fromLatLng(e.target.getLatLng()), width, height),
                }),
              dragend: (e) => {
                suppressNextClick();
                setVx(null);
                onEdit(d.id, {
                  pts: bend(i + 1, clamp(fromLatLng(e.target.getLatLng()), width, height)),
                });
              },
            }}
          />
        ))}
      {knobs &&
        spots.c.map((p, i) => {
          const canStop = d.kind === "route" && i > 0 && i < d.pts.length - 1;
          const stop = d.stops?.[i] ?? 0;
          return (
            <Marker
              key={i}
              position={p}
              icon={VX}
              draggable
              zIndexOffset={600}
              bubblingMouseEvents={false}
              title={
                canStop
                  ? tr("Потяни, чтобы сдвинуть. Нажми, чтобы задать остановку")
                  : tr("Потяни, чтобы растянуть или повернуть")
              }
              eventHandlers={{
                drag: (e) =>
                  setVx({
                    i,
                    p: clamp(fromLatLng(e.target.getLatLng()), width, height),
                  }),
                contextmenu: () => {
                  if (hit && d.pts.length > 2)
                    onEdit(d.id, { pts: d.pts.filter((_, k) => k !== i) });
                },
                dragend: (e) => {
                  suppressNextClick();
                  const q = clamp(fromLatLng(e.target.getLatLng()), width, height);
                  setVx(null);
                  onEdit(d.id, { pts: d.pts.map((x, k) => (k === i ? q : x)) });
                },
              }}
            >
              {canStop && (
                <Popup>
                  <div className="line-pop">
                    <b>{tr("Остановка на точке")}</b>
                    <div className="waits">
                      {STOPS.map((w) => (
                        <button
                          key={w}
                          className={w === stop ? "on" : ""}
                          onClick={() => setStop(i, w)}
                        >
                          {w ? `${w} ${tr("с")}` : tr("нет")}
                        </button>
                      ))}
                    </div>
                    <label>
                      {tr("Своя, с")}
                      <input
                        type="number"
                        min={0}
                        step={5}
                        value={stop}
                        onChange={(e) => setStop(i, +e.target.value)}
                      />
                    </label>
                  </div>
                </Popup>
              )}
            </Marker>
          );
        })}
    </>
  );
}

type DrawerProps = {
  tool: ToolId;
  side: Side;
  mvs: MoveClass[];
  brushColor?: string;
  brushWidth?: number;
  onStroke?: (s: Stroke | null) => void;
  width: number;
  height: number;
  onDraw: (d: Drawing) => void;
};

function Drawer({
  tool,
  side,
  mvs,
  brushColor,
  brushWidth,
  onStroke,
  width,
  height,
  onDraw,
}: DrawerProps) {
  const map = useMap();
  const [pts, setPts] = useState<Point[]>([]);
  const [cur, setCur] = useState<Point | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const on = tool === "arrow" || tool === "route" || tool === "strike";
  const brush = tool === "brush";
  const many = tool === "route" || tool === "strike";
  const scale = useScale(map);
  const { mount, mapK } = useSim();

  useEffect(() => {
    setPts([]);
    setCur(null);
    const el = map.getContainer();
    if (on || brush) map.doubleClickZoom.disable();
    else map.doubleClickZoom.enable();
    if (!brush) return;
    map.dragging.disable();
    el.style.touchAction = "none";
    return () => {
      map.dragging.enable();
      el.style.touchAction = "";
    };
  }, [tool, on, brush, map]);

  useEffect(() => {
    if (!brush) return;
    const el = map.getContainer();
    let active = false;
    let stroke: Point[] = [];
    const pointers = new Set<number>();

    const cancelStroke = () => {
      if (!active) return;
      active = false;
      stroke = [];
      setPts([]);
      map.touchZoom.enable();
    };

    const down = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const target = e.target as HTMLElement | null;
      if (target?.closest(".leaflet-control, .leaflet-popup, .sel-anchor, .draw-bar")) return;
      if (e.pointerType !== "mouse") {
        pointers.add(e.pointerId);
        if (pointers.size > 1) {
          cancelStroke();
          return;
        }
      }
      e.preventDefault();
      e.stopPropagation();
      active = true;
      map.touchZoom.disable();
      stroke = [clamp(fromLatLng(map.mouseEventToLatLng(e)), width, height)];
      setPts(stroke);
    };

    const move = (e: PointerEvent) => {
      if (!active || pointers.size > 1) return;
      const p = clamp(fromLatLng(map.mouseEventToLatLng(e)), width, height);
      const last = stroke[stroke.length - 1];
      const step = Math.max(1, 2 / Math.pow(2, map.getZoom()));
      if (last && Math.hypot(p.x - last.x, p.y - last.y) < step) return;
      stroke = [...stroke, p];
      setPts(stroke);
    };

    const stop = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") pointers.delete(e.pointerId);
      if (!active) return;
      active = false;
      map.touchZoom.enable();
      suppressNextClick();
      if (stroke.length >= 2 && pathLen(stroke) >= 3) {
        const tol = 1 / Math.pow(2, map.getZoom());
        const pts = LineUtil.simplify(
          stroke.map((q) => point(q.x, q.y)),
          tol,
        ).map((q) => ({
          x: Math.round(q.x * 10) / 10,
          y: Math.round(q.y * 10) / 10,
        }));
        onDraw({
          id: crypto.randomUUID(),
          kind: "brush",
          side,
          mv: mvs[0] ?? "logi",
          ...(brushColor ? { color: brushColor } : {}),
          ...(brushWidth ? { width: brushWidth } : {}),
          pts,
        });
      }
      stroke = [];
      setPts([]);
    };

    const abort = (e: MouseEvent) => {
      if (!active) return;
      e.preventDefault();
      cancelStroke();
    };

    el.addEventListener("pointerdown", down, true);
    el.addEventListener("contextmenu", abort, true);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    return () => {
      map.touchZoom.enable();
      el.removeEventListener("pointerdown", down, true);
      el.removeEventListener("contextmenu", abort, true);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
  }, [brush, map, side, mvs, brushColor, brushWidth, width, height, onDraw]);

  useEffect(() => {
    onStroke?.(
      brush && pts.length > 1
        ? { pts, color: brushColor ?? sideInfo(side).color, width: brushWidth ?? 4 }
        : null,
    );
  }, [brush, pts, onStroke, brushColor, brushWidth, side]);

  useEffect(() => () => onStroke?.(null), [onStroke]);

  const finish = (list: Point[]) => {
    const clean = list.filter(
      (p, i) => i === 0 || Math.hypot(p.x - list[i - 1].x, p.y - list[i - 1].y) > 1,
    );
    if (clean.length >= 2 && pathLen(clean) >= 10)
      onDraw({
        id: crypto.randomUUID(),
        kind: tool as DrawKind,
        side,
        ...(tool === "strike" ? { mv: mvs[0] ?? "logi" } : mvs.length ? { mv: mvs[0] } : {}),
        ...(mvs.length > 1 && tool !== "strike" ? { mvs } : {}),
        pts: clean,
      });
    setPts([]);
    setCur(null);
  };
  const undo = () => setPts((prev) => prev.slice(0, -1));
  const cancel = () => {
    setPts([]);
    setCur(null);
  };

  useMapEvents({
    click(e) {
      if (!on) return;
      const p = clamp(fromLatLng(e.latlng), width, height);
      if (tool === "arrow") {
        if (pts.length) finish([pts[0], p]);
        else setPts([p]);
      } else setPts([...pts, p]);
    },
    dblclick() {
      if (many) finish(pts);
    },
    contextmenu() {
      if (many && pts.length > 1) finish(pts);
      else setPts([]);
    },
    mousemove(e) {
      if (on && pts.length) setCur(clamp(fromLatLng(e.latlng), width, height));
    },
  });

  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && many) finish(pts);
      if (e.key === "Backspace") undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const shown = on && pts.length > 0;
  useEffect(() => {
    if (!shown || !bar.current) return;
    DomEvent.disableClickPropagation(bar.current);
    DomEvent.disableScrollPropagation(bar.current);
  }, [shown]);

  if (brush) {
    if (pts.length < 2) return null;
    const color = brushColor ?? sideInfo(side).color;
    const weight = brushWidth ?? 4;
    return (
      <>
        <Polyline
          positions={ll(pts)}
          interactive={false}
          pathOptions={{
            color: "#000",
            weight: weight + 2.5,
            opacity: 0.35,
            lineCap: "round",
            lineJoin: "round",
          }}
        />
        <Polyline
          positions={ll(pts)}
          interactive={false}
          pathOptions={{
            color,
            weight,
            opacity: 0.95,
            lineCap: "round",
            lineJoin: "round",
          }}
        />
      </>
    );
  }

  if (!on || !pts.length) return null;
  const all = cur ? [...pts, cur] : pts;
  const len = pathLen(all);
  const tip = cur ?? (pts.length > 1 ? pts[pts.length - 1] : null);
  return (
    <>
      {tool === "strike" && all.length > 1 && (
        <Polygon
          positions={ll(strike(all, scale))}
          interactive={false}
          pathOptions={{
            color: "#111",
            weight: 1.5,
            opacity: 0.6,
            fillColor: sideInfo(side).color,
            fillOpacity: 0.35,
          }}
        />
      )}
      <Polyline
        positions={ll(all)}
        interactive={false}
        pathOptions={{
          color: sideInfo(side).color,
          weight: 3,
          opacity: 0.7,
          dashArray: "4 6",
        }}
      />
      {tip && (
        <Marker
          position={toLatLng(tip.x, tip.y)}
          icon={textIcon(
            "draw-len",
            tool === "strike" || !mvs.length
              ? fmtLen(len)
              : `${fmtLen(len)}${mvs.length > 1 ? "<br>" : " · "}${etaText(all, mvs, 0, mount, mapK)}`,
          )}
          interactive={false}
        />
      )}
      <div ref={bar} className="draw-bar">
        <button onClick={undo}>↶ {tr("Точка")}</button>
        {many && (
          <button className="ok" disabled={pts.length < 2} onClick={() => finish(pts)}>
            ✓ {tr("Готово")}
          </button>
        )}
        <button onClick={cancel}>✕ {tr("Отмена")}</button>
      </div>
    </>
  );
}

type Props = {
  drawings: Drawing[];
  tool: ToolId;
  dim: boolean;
  side: Side;
  mvs: MoveClass[];
  brushColor?: string;
  brushWidth?: number;
  onStroke?: (s: Stroke | null) => void;
  width: number;
  height: number;
  selected: Set<string>;
  colors: Record<number, string>;
  onDraw: (d: Drawing) => void;
  onRemove: (id: string) => void;
  onEdit: (id: string, patch: Partial<Drawing>) => void;
  onSelect: (ids: string[], add: boolean) => void;
  onMove: (id: string, dx: number, dy: number) => void;
  dragIds: (id: string) => string[];
};

function Drawings({
  drawings,
  tool,
  dim,
  side,
  mvs,
  brushColor,
  brushWidth,
  onStroke,
  width,
  height,
  selected,
  colors,
  onDraw,
  onRemove,
  onEdit,
  onSelect,
  onMove,
  dragIds,
}: Props) {
  return (
    <>
      {drawings.map((d) => (
        <Line
          key={d.id}
          d={d}
          tool={tool}
          dim={dim}
          on={selected.has(d.id)}
          width={width}
          height={height}
          tint={d.g ? colors[d.g] : undefined}
          onRemove={onRemove}
          onEdit={onEdit}
          onSelect={onSelect}
          onMove={onMove}
          dragIds={dragIds}
        />
      ))}
      <Drawer
        tool={tool}
        side={side}
        mvs={mvs}
        brushColor={brushColor}
        brushWidth={brushWidth}
        onStroke={onStroke}
        width={width}
        height={height}
        onDraw={onDraw}
      />
    </>
  );
}

export default memo(Drawings);
