import { useEffect, useRef, useState, type RefObject } from "react";
import { Marker, Rectangle, useMap, useMapEvents } from "react-leaflet";
import {
  divIcon,
  type DivIcon,
  type Marker as LeafletMarker,
  type Rectangle as LeafletRectangle,
} from "leaflet";
import { frameBounds, type Frame } from "../frames";
import { toLatLng } from "../map/coords";
import { sideInfo, type Placed } from "../objects";

const PAD = 22;
const GOLD = "#d4a73a";
const MIXED = "#e8e8e8";

type Box = {
  key: string;
  ids: string[];
  num?: number;
  active: boolean;
  color: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
};

type FramesRef = RefObject<Map<string, Frame>>;

const icons = new Map<string, DivIcon>();
const numIcon = (n: number, color: string, active: boolean) => {
  const key = `${n}${color}${active}`;
  if (!icons.has(key)) {
    const text = color === MIXED ? "#15171c" : "#fff";
    icons.set(
      key,
      divIcon({
        className: active ? "group-num on" : "group-num",
        html: `<span style="background:${color};color:${text}">${n}</span>`,
        iconSize: [18, 18],
      }),
    );
  }
  return icons.get(key)!;
};

const groupColor = (members: Placed[]) =>
  members.every((m) => m.side === members[0].side)
    ? sideInfo(members[0].side).color
    : MIXED;

function FrameBox({ box, frames }: { box: Box; frames: FramesRef }) {
  const rect = useRef<LeafletRectangle>(null);
  const label = useRef<LeafletMarker>(null);
  const { key, ids, x0, y0, x1, y1 } = box;

  useEffect(() => {
    if (!rect.current) return;
    const reg = frames.current;
    reg.set(key, { rect: rect.current, label: label.current, ids, x0, y0, x1, y1 });
    return () => {
      reg.delete(key);
    };
  }, [frames, key, ids, x0, y0, x1, y1]);

  return (
    <>
      <Rectangle
        ref={rect}
        bounds={frameBounds(box)}
        interactive={false}
        pathOptions={{
          color: box.color,
          weight: box.active ? 2.5 : 1.5,
          opacity: box.active ? 1 : 0.9,
          dashArray: box.active && box.num !== undefined ? undefined : "6 4",
          fill: false,
        }}
      />
      {box.num !== undefined && (
        <Marker
          ref={label}
          position={toLatLng(x0, y0)}
          icon={numIcon(box.num, box.color, box.active)}
          interactive={false}
        />
      )}
    </>
  );
}

type Props = { objects: Placed[]; selected: Set<string>; frames: FramesRef };

export default function Frames({ objects, selected, frames }: Props) {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  const pad = PAD / 2 ** zoom;

  const box = (
    key: string,
    members: Placed[],
    active: boolean,
    color: string,
    num?: number,
  ): Box => ({
    key,
    num,
    active,
    color,
    ids: members.map((m) => m.id),
    x0: Math.min(...members.map((m) => m.x)) - pad,
    y0: Math.min(...members.map((m) => m.y)) - pad,
    x1: Math.max(...members.map((m) => m.x)) + pad,
    y1: Math.max(...members.map((m) => m.y)) + pad,
  });

  const groups = new Map<number, Placed[]>();
  for (const o of objects) if (o.g) groups.set(o.g, [...(groups.get(o.g) ?? []), o]);

  const boxes: Box[] = [];
  let covered = 0;
  for (const [g, members] of groups) {
    const active = members.every((m) => selected.has(m.id));
    if (active) covered += members.length;
    boxes.push(box(`g${g}`, members, active, groupColor(members), g));
  }
  const sel = objects.filter((o) => selected.has(o.id));
  if (sel.length && covered !== sel.length) boxes.push(box("sel", sel, true, GOLD));

  return boxes.map((b) => <FrameBox key={b.key} box={b} frames={frames} />);
}
