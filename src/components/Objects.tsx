import { useRef } from "react";
import { Circle, Marker, Tooltip } from "react-leaflet";
import {
  divIcon,
  type Circle as LeafletCircle,
  type DivIcon,
  type LeafletMouseEvent,
} from "leaflet";
import { fromLatLng, toLatLng, type Point } from "../map/coords";
import { iconUrl, objectInfo, sideInfo, type Placed } from "../objects";
import type { ToolId } from "../tools";

const FOB_RADIUS = 150;
const ICON_SIZE = 32;
const ROTATE_SNAP = 5;

const icons = new Map<string, DivIcon>();
const getIcon = (url: string, angle: number) => {
  const key = `${url}@${angle}`;
  if (!icons.has(key)) {
    icons.set(
      key,
      divIcon({
        className: "obj-marker",
        html: `<img src="${url}" style="transform: rotate(${angle}deg)" alt="">`,
        iconSize: [ICON_SIZE, ICON_SIZE],
      }),
    );
  }
  return icons.get(key)!;
};

const stopClick = (e: MouseEvent) => e.stopPropagation();
const suppressNextClick = () => {
  window.addEventListener("click", stopClick, { capture: true, once: true });
  setTimeout(() => window.removeEventListener("click", stopClick, true));
};

function rotateByDrag(
  e: LeafletMouseEvent,
  start: number,
  onDone: (angle: number) => void,
) {
  e.originalEvent.preventDefault();
  const el: HTMLElement = e.target.getElement();
  const img = el.querySelector("img")!;
  const r = el.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  let angle = start;
  const move = (ev: MouseEvent) => {
    const deg =
      (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI + 90;
    angle = (Math.round(deg / ROTATE_SNAP) * ROTATE_SNAP + 360) % 360;
    img.style.transform = `rotate(${angle}deg)`;
  };
  const up = () => {
    document.removeEventListener("mousemove", move);
    document.removeEventListener("mouseup", up);
    suppressNextClick();
    onDone(angle);
  };
  document.addEventListener("mousemove", move);
  document.addEventListener("mouseup", up);
}

type Handlers = {
  tool: ToolId;
  onMove: (id: string, p: Point) => void;
  onRotate: (id: string, angle: number) => void;
  onRemove: (id: string) => void;
  onHover: (id: string | null) => void;
};

function ObjectMarker({
  o,
  tool,
  onMove,
  onRotate,
  onRemove,
  onHover,
}: Handlers & { o: Placed }) {
  const zone = useRef<LeafletCircle>(null);
  const pos = toLatLng(o.x, o.y);
  return (
    <>
      {o.type === "deployable_fob" && (
        <Circle
          ref={zone}
          center={pos}
          radius={FOB_RADIUS}
          interactive={false}
          pathOptions={{
            color: sideInfo(o.side).color,
            weight: 1,
            fillOpacity: 0.08,
          }}
        />
      )}
      <Marker
        position={pos}
        icon={getIcon(iconUrl(o.type, o.side), o.angle)}
        draggable={tool !== "eraser"}
        eventHandlers={{
          drag: (e) => zone.current?.setLatLng(e.target.getLatLng()),
          dragend: (e) => onMove(o.id, fromLatLng(e.target.getLatLng())),
          mousedown: (e) => {
            if (e.originalEvent.shiftKey) {
              rotateByDrag(e, o.angle, (a) => onRotate(o.id, a));
            }
          },
          click: () => {
            if (tool === "eraser") onRemove(o.id);
          },
          contextmenu: () => onRemove(o.id),
          mouseover: () => onHover(o.id),
          mouseout: () => onHover(null),
        }}
      >
        <Tooltip direction="top" offset={[0, -ICON_SIZE / 2]}>
          {objectInfo(o.type).name}
        </Tooltip>
      </Marker>
    </>
  );
}

export default function Objects({
  objects,
  ...handlers
}: Handlers & { objects: Placed[] }) {
  return objects.map((o) => <ObjectMarker key={o.id} o={o} {...handlers} />);
}
