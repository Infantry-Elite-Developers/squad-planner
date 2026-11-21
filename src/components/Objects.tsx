import { useRef, type RefObject } from "react";
import { Circle, Marker, Tooltip, useMap } from "react-leaflet";
import {
  divIcon,
  type Circle as LeafletCircle,
  type DivIcon,
  type LeafletEvent,
  type LeafletMouseEvent,
  type Marker as LeafletMarker,
} from "leaflet";
import { suppressNextClick } from "../dom";
import { useTint } from "../tint";
import { shiftFrames, type Frame } from "../frames";
import { fromLatLng, toLatLng, type Point } from "../map/coords";
import { iconUrl, sideInfo, type Placed } from "../objects";
import { Name } from "../labels";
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
  onMoveGroup: (ids: string[], dx: number, dy: number) => void;
  onRotate: (id: string, angle: number) => void;
  onRemove: (id: string) => void;
  onSelect: (ids: string[], add: boolean) => void;
  onHover: (id: string | null) => void;
};

type Layers = {
  markers: RefObject<Map<string, LeafletMarker>>;
  zones: RefObject<Map<string, LeafletCircle>>;
  frames: RefObject<Map<string, Frame>>;
};

function ObjectMarker({
  o,
  group,
  markers,
  zones,
  frames,
  tool,
  onMove,
  onMoveGroup,
  onRotate,
  onRemove,
  onSelect,
  onHover,
  ring,
}: Handlers & Layers & { o: Placed; group: Placed[] | null; ring?: string }) {
  const map = useMap();
  const pos = toLatLng(o.x, o.y);
  const src = useTint(iconUrl(o.type, o.side), ring);
  const drag = (e: LeafletEvent) => {
    const p = fromLatLng(e.target.getLatLng());
    const [dx, dy] = [p.x - o.x, p.y - o.y];
    const moving = group ?? [o];
    for (const g of moving) {
      const gl = toLatLng(g.x + dx, g.y + dy);
      if (g.id !== o.id) markers.current.get(g.id)?.setLatLng(gl);
      zones.current.get(g.id)?.setLatLng(gl);
    }
    shiftFrames(frames.current, new Set(moving.map((g) => g.id)), dx, dy);
    map.fire("seldrag", { ids: moving.map((g) => g.id), dx, dy });
  };
  return (
    <>
      {o.type === "deployable_fob" && (
        <Circle
          ref={(c) => {
            if (c) zones.current.set(o.id, c);
            else zones.current.delete(o.id);
          }}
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
        ref={(m) => {
          if (m) markers.current.set(o.id, m);
          else markers.current.delete(o.id);
        }}
        position={pos}
        icon={getIcon(src, o.angle)}
        keyboard={false}
        draggable={tool !== "eraser"}
        eventHandlers={{
          drag,
          dragend: (e) => {
            map.fire("seldrag", { ids: [], dx: 0, dy: 0 });
            const p = fromLatLng(e.target.getLatLng());
            if (group) onMoveGroup(group.map((g) => g.id), p.x - o.x, p.y - o.y);
            else onMove(o.id, p);
          },
          mousedown: (e) => {
            if (e.originalEvent.shiftKey) {
              rotateByDrag(e, o.angle, (a) => onRotate(o.id, a));
            }
          },
          click: (e) => {
            if (tool === "eraser") onRemove(o.id);
            else if (tool === "pan" || tool === "select")
              onSelect([o.id], e.originalEvent.ctrlKey || tool === "select");
          },
          contextmenu: () => onRemove(o.id),
          mouseover: () => onHover(o.id),
          mouseout: () => onHover(null),
        }}
      >
        <Tooltip direction="top" offset={[0, -ICON_SIZE / 2]}>
          <Name o={o} />
        </Tooltip>
      </Marker>
    </>
  );
}

export default function Objects({
  objects,
  selected,
  frames,
  colors,
  ...handlers
}: Handlers & {
  objects: Placed[];
  selected: Set<string>;
  colors: Record<number, string>;
  frames: RefObject<Map<string, Frame>>;
}) {
  const markers = useRef(new Map<string, LeafletMarker>());
  const zones = useRef(new Map<string, LeafletCircle>());
  const sel = objects.filter((o) => selected.has(o.id));
  const groupOf = (o: Placed) => (selected.has(o.id) && sel.length > 1 ? sel : null);
  return objects.map((o) => (
    <ObjectMarker
      key={o.id}
      o={o}
      group={groupOf(o)}
      ring={o.g ? colors[o.g] : undefined}
      markers={markers}
      zones={zones}
      frames={frames}
      {...handlers}
    />
  ));
}
