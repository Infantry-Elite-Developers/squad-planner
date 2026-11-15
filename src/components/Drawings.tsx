import { memo, useEffect, useRef, useState } from "react";
import { Marker, Polyline, Popup, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { divIcon, DomEvent } from "leaflet";
import { fromLatLng, toLatLng, type Point } from "../map/coords";
import { sideInfo, type Side } from "../objects";
import type { ToolId } from "../tools";
import { fmtLen, pathLen, type DrawKind, type Drawing } from "../drawings";
import { eta, fmtTime, moveInfo, MOVES, type MoveClass } from "../speeds";
import { TOUCH } from "../touch";

const ll = (pts: Point[]) => pts.map((p) => toLatLng(p.x, p.y));

const headIcon = (a: Point, b: Point, color: string) => {
  const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  return divIcon({
    className: "arrow-head",
    html: `<div style="transform: rotate(${deg}deg); border-left-color: ${color}"></div>`,
    iconSize: [20, 20],
  });
};

const textIcon = (cls: string, text: string) =>
  divIcon({ className: cls, html: `<span>${text}</span>`, iconSize: [0, 0] });

const etaText = (len: number, mv: MoveClass) => `${moveInfo(mv).short} ${fmtTime(eta(len, mv))}`;

const WAITS = [0, 10, 20, 30, 60];

type LineProps = {
  d: Drawing;
  tool: ToolId;
  onRemove: (id: string) => void;
  onEdit: (id: string, patch: Partial<Drawing>) => void;
};

function Line({ d, tool, onRemove, onEdit }: LineProps) {
  const color = sideInfo(d.side).color;
  const pos = ll(d.pts);
  const n = d.pts.length;
  const len = pathLen(d.pts);
  const mv = d.mv ?? "logi";
  const wait = d.wait ?? 0;
  const setWait = (w: number) => onEdit(d.id, { wait: Math.max(0, Math.round(w) || 0) });
  return (
    <>
      <Polyline
        positions={pos}
        interactive={false}
        pathOptions={{ color: "#000", weight: 6, opacity: 0.35, lineCap: "round", lineJoin: "round" }}
      />
      <Polyline
        positions={pos}
        interactive={false}
        pathOptions={{
          color,
          weight: 3.5,
          opacity: 0.95,
          lineCap: "round",
          lineJoin: "round",
          dashArray: d.kind === "route" ? "10 8" : undefined,
        }}
      />
      <Polyline
        positions={pos}
        bubblingMouseEvents={false}
        pathOptions={{ color: "#000", weight: TOUCH ? 28 : 16, opacity: 0 }}
        eventHandlers={{
          click: () => tool === "eraser" && onRemove(d.id),
          contextmenu: () => onRemove(d.id),
        }}
      >
        <Tooltip sticky>
          <div className="eta-tip">
            <b>{fmtLen(len)}</b>
            {MOVES.map((m) => (
              <div key={m.id} className={m.id === mv ? "on" : ""}>
                <span>{m.short}</span>
                <span>{fmtTime(eta(len, m.id))}</span>
              </div>
            ))}
          </div>
        </Tooltip>
        {tool === "pan" && (
          <Popup>
            <div className="line-pop">
              <b>Задержка старта</b>
              <div className="waits">
                {WAITS.map((w) => (
                  <button key={w} className={w === wait ? "on" : ""} onClick={() => setWait(w)}>
                    {w ? `${w} с` : "нет"}
                  </button>
                ))}
              </div>
              <label>
                Своя, с
                <input
                  type="number"
                  min={0}
                  step={5}
                  value={wait}
                  onChange={(e) => setWait(+e.target.value)}
                />
              </label>
            </div>
          </Popup>
        )}
      </Polyline>
      {n > 1 && (
        <>
          <Marker
            position={pos[n - 1]}
            icon={headIcon(d.pts[n - 2], d.pts[n - 1], color)}
            interactive={false}
          />
          <Marker
            position={pos[n - 1]}
            icon={textIcon("draw-eta", etaText(len, mv) + (wait ? ` · старт +${fmtTime(wait)}` : ""))}
            interactive={false}
          />
        </>
      )}
    </>
  );
}

type DrawerProps = { tool: ToolId; side: Side; mv: MoveClass; onDraw: (d: Drawing) => void };

function Drawer({ tool, side, mv, onDraw }: DrawerProps) {
  const map = useMap();
  const [pts, setPts] = useState<Point[]>([]);
  const [cur, setCur] = useState<Point | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const on = tool === "arrow" || tool === "route";

  useEffect(() => {
    setPts([]);
    setCur(null);
    if (on) map.doubleClickZoom.disable();
    else map.doubleClickZoom.enable();
  }, [tool, on, map]);

  const finish = (list: Point[]) => {
    const clean = list.filter(
      (p, i) => i === 0 || Math.hypot(p.x - list[i - 1].x, p.y - list[i - 1].y) > 1,
    );
    if (clean.length >= 2)
      onDraw({ id: crypto.randomUUID(), kind: tool as DrawKind, side, mv, pts: clean });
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
      const p = fromLatLng(e.latlng);
      if (tool === "arrow") {
        if (pts.length) finish([pts[0], p]);
        else setPts([p]);
      } else setPts([...pts, p]);
    },
    dblclick() {
      if (tool === "route") finish(pts);
    },
    contextmenu() {
      if (tool === "route" && pts.length > 1) finish(pts);
      else setPts([]);
    },
    mousemove(e) {
      if (on && pts.length) setCur(fromLatLng(e.latlng));
    },
  });

  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && tool === "route") finish(pts);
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

  if (!on || !pts.length) return null;
  const all = cur ? [...pts, cur] : pts;
  const len = pathLen(all);
  const tip = cur ?? (pts.length > 1 ? pts[pts.length - 1] : null);
  return (
    <>
      <Polyline
        positions={ll(all)}
        interactive={false}
        pathOptions={{ color: sideInfo(side).color, weight: 3, opacity: 0.7, dashArray: "4 6" }}
      />
      {tip && (
        <Marker
          position={toLatLng(tip.x, tip.y)}
          icon={textIcon("draw-len", `${fmtLen(len)} · ${etaText(len, mv)}`)}
          interactive={false}
        />
      )}
      <div ref={bar} className="draw-bar">
        <button onClick={undo}>↶ Точка</button>
        {tool === "route" && (
          <button className="ok" disabled={pts.length < 2} onClick={() => finish(pts)}>
            ✓ Готово
          </button>
        )}
        <button onClick={cancel}>✕ Отмена</button>
      </div>
    </>
  );
}

type Props = {
  drawings: Drawing[];
  tool: ToolId;
  side: Side;
  mv: MoveClass;
  onDraw: (d: Drawing) => void;
  onRemove: (id: string) => void;
  onEdit: (id: string, patch: Partial<Drawing>) => void;
};

function Drawings({ drawings, tool, side, mv, onDraw, onRemove, onEdit }: Props) {
  return (
    <>
      {drawings.map((d) => (
        <Line key={d.id} d={d} tool={tool} onRemove={onRemove} onEdit={onEdit} />
      ))}
      <Drawer tool={tool} side={side} mv={mv} onDraw={onDraw} />
    </>
  );
}

export default memo(Drawings);
