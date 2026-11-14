import { memo, useEffect, useState } from "react";
import { Marker, Polyline, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { divIcon } from "leaflet";
import { fromLatLng, toLatLng, type Point } from "../map/coords";
import { sideInfo, type Side } from "../objects";
import type { ToolId } from "../tools";
import { fmtLen, pathLen, type DrawKind, type Drawing } from "../drawings";

const ll = (pts: Point[]) => pts.map((p) => toLatLng(p.x, p.y));

const headIcon = (a: Point, b: Point, color: string) => {
  const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  return divIcon({
    className: "arrow-head",
    html: `<div style="transform: rotate(${deg}deg); border-left-color: ${color}"></div>`,
    iconSize: [20, 20],
  });
};

const lenIcon = (text: string) =>
  divIcon({ className: "draw-len", html: `<span>${text}</span>`, iconSize: [0, 0] });

type LineProps = { d: Drawing; tool: ToolId; onRemove: (id: string) => void };

function Line({ d, tool, onRemove }: LineProps) {
  const color = sideInfo(d.side).color;
  const pos = ll(d.pts);
  const n = d.pts.length;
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
        pathOptions={{ color: "#000", weight: 16, opacity: 0 }}
        eventHandlers={{
          click: () => tool === "eraser" && onRemove(d.id),
          contextmenu: () => onRemove(d.id),
        }}
      >
        <Tooltip sticky>{fmtLen(pathLen(d.pts))}</Tooltip>
      </Polyline>
      {n > 1 && (
        <Marker
          position={pos[n - 1]}
          icon={headIcon(d.pts[n - 2], d.pts[n - 1], color)}
          interactive={false}
        />
      )}
    </>
  );
}

type DrawerProps = { tool: ToolId; side: Side; onDraw: (d: Drawing) => void };

function Drawer({ tool, side, onDraw }: DrawerProps) {
  const map = useMap();
  const [pts, setPts] = useState<Point[]>([]);
  const [cur, setCur] = useState<Point | null>(null);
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
      onDraw({ id: crypto.randomUUID(), kind: tool as DrawKind, side, pts: clean });
    setPts([]);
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
      if (e.key === "Backspace") setPts((prev) => prev.slice(0, -1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!on || !pts.length) return null;
  const all = cur ? [...pts, cur] : pts;
  return (
    <>
      <Polyline
        positions={ll(all)}
        interactive={false}
        pathOptions={{ color: sideInfo(side).color, weight: 3, opacity: 0.7, dashArray: "4 6" }}
      />
      {cur && (
        <Marker
          position={toLatLng(cur.x, cur.y)}
          icon={lenIcon(fmtLen(pathLen(all)))}
          interactive={false}
        />
      )}
    </>
  );
}

type Props = {
  drawings: Drawing[];
  tool: ToolId;
  side: Side;
  onDraw: (d: Drawing) => void;
  onRemove: (id: string) => void;
};

function Drawings({ drawings, tool, side, onDraw, onRemove }: Props) {
  return (
    <>
      {drawings.map((d) => (
        <Line key={d.id} d={d} tool={tool} onRemove={onRemove} />
      ))}
      <Drawer tool={tool} side={side} onDraw={onDraw} />
    </>
  );
}

export default memo(Drawings);
