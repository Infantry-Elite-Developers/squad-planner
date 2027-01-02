import { useEffect, useRef, type RefObject } from "react";
import { Circle, Marker, Tooltip, useMap } from "react-leaflet";
import {
  divIcon,
  type Circle as LeafletCircle,
  type DivIcon,
  type LeafletEvent,
  type LeafletMouseEvent,
  type Marker as LeafletMarker,
} from "leaflet";
import { ctrlTap, suppressNextClick } from "../dom";
import { useTint } from "../tint";
import { endPreview, onPreview, preview } from "../drag";
import { fromLatLng, toLatLng, type Point } from "../map/coords";
import { iconUrl, sideInfo, type Placed } from "../objects";
import { Name } from "../labels";
import { draws, type ToolId } from "../tools";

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
  onTurn: (angle: number) => void,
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
    const deg = (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI + 90;
    const next = (Math.round(deg / ROTATE_SNAP) * ROTATE_SNAP + 360) % 360;
    if (next === angle) return;
    angle = next;
    img.style.transform = `rotate(${angle}deg)`;
    onTurn(angle);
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
  dragIds: (id: string) => string[];
  onRotate: (id: string, angle: number) => void;
  onRemove: (id: string) => void;
  onSelect: (ids: string[], add: boolean) => void;
  onHover: (id: string | null) => void;
};

type Layers = {
  markers: RefObject<Map<string, LeafletMarker>>;
  zones: RefObject<Map<string, LeafletCircle>>;
};

function ObjectMarker({
  o,
  group,
  markers,
  zones,
  tool,
  onMove,
  onMoveGroup,
  dragIds,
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
    preview(map, { ids: dragIds(o.id), src: o.id, dx: p.x - o.x, dy: p.y - o.y });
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
            endPreview(map);
            const p = fromLatLng(e.target.getLatLng());
            if (group)
              onMoveGroup(
                group.map((g) => g.id),
                p.x - o.x,
                p.y - o.y,
              );
            else onMove(o.id, p);
          },
          mousedown: (e) => {
            if (e.originalEvent.shiftKey) {
              rotateByDrag(
                e,
                o.angle,
                (rot) => preview(map, { ids: [o.id], src: o.id, dx: 0, dy: 0, rot }),
                (a) => {
                  endPreview(map);
                  onRotate(o.id, a);
                },
              );
            }
          },
          click: (e) => {
            if (tool === "eraser") onRemove(o.id);
            else if (tool === "pan" || tool === "select")
              onSelect([o.id], e.originalEvent.ctrlKey || tool === "select");
          },
          contextmenu: (e) => {
            if (draws(tool)) return;
            if (ctrlTap(e.originalEvent)) onSelect([o.id], true);
            else onRemove(o.id);
          },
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
  colors,
  ...handlers
}: Handlers & {
  objects: Placed[];
  selected: Set<string>;
  colors: Record<number, string>;
}) {
  const map = useMap();
  const markers = useRef(new Map<string, LeafletMarker>());
  const zones = useRef(new Map<string, LeafletCircle>());
  useEffect(
    () =>
      onPreview(map, ({ ids, src, dx, dy, rot }) => {
        for (const o of objects) {
          if (!ids.includes(o.id)) continue;
          const ll = toLatLng(o.x + dx, o.y + dy);
          const m = markers.current.get(o.id);
          if (o.id !== src) {
            m?.setLatLng(ll);
            const img = m?.getElement()?.querySelector("img");
            if (img) img.style.transform = `rotate(${rot ?? o.angle}deg)`;
          }
          zones.current.get(o.id)?.setLatLng(ll);
        }
      }),
    [map, objects],
  );
  const sel = objects.filter((o) => selected.has(o.id));
  const groupOf = (o: Placed) => (selected.has(o.id) && selected.size > 1 ? sel : null);
  return objects.map((o) => (
    <ObjectMarker
      key={o.id}
      o={o}
      group={groupOf(o)}
      ring={o.g ? colors[o.g] : undefined}
      markers={markers}
      zones={zones}
      {...handlers}
    />
  ));
}
