import { useEffect, useRef, useState, type RefObject } from "react";
import { Marker, Rectangle, useMap, useMapEvents } from "react-leaflet";
import {
  divIcon,
  type DivIcon,
  type Marker as LeafletMarker,
  type Rectangle as LeafletRectangle,
} from "leaflet";
import type { Drawing } from "../drawings";
import { frameBounds, type Frame } from "../frames";
import { toLatLng } from "../map/coords";
import { MIXED_COLOR, groupColor, sideInfo, type Placed } from "../objects";

const PAD = 22;
const GOLD = "#d4a73a";

type Box = {
  key: string;
  ids: string[];
  num?: number;
  name?: string;
  active: boolean;
  color: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
};

type FramesRef = RefObject<Map<string, Frame>>;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const icons = new Map<string, DivIcon>();
const numIcon = (n: number, color: string, active: boolean, name = "") => {
  const key = `${n}${color}${active}${name}`;
  if (!icons.has(key)) {
    const text = color === MIXED_COLOR ? "#15171c" : "#fff";
    const label = name ? `<em>${esc(name)}</em>` : "";
    icons.set(
      key,
      divIcon({
        className: active ? "group-num on" : "group-num",
        html: `<span style="background:${color};color:${text}">${n}</span>${label}`,
        iconSize: [18, 18],
      }),
    );
  }
  return icons.get(key)!;
};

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
          icon={numIcon(box.num, box.color, box.active, box.name)}
          interactive={false}
        />
      )}
    </>
  );
}

type Props = {
  objects: Placed[];
  lines: Drawing[];
  selected: Set<string>;
  names: Record<number, string>;
  colors: Record<number, string>;
  frames: FramesRef;
};

export default function Frames({ objects, lines, selected, names, colors, frames }: Props) {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  const pad = PAD / 2 ** zoom;

  const box = (
    key: string,
    members: Placed[],
    lns: Drawing[],
    active: boolean,
    color: string,
    num?: number,
  ): Box => {
    const pts = members.length ? members : lns.flatMap((d) => d.pts);
    return {
      key,
      num,
      active,
      color,
      ids: members.map((m) => m.id),
      x0: Math.min(...pts.map((m) => m.x)) - pad,
      y0: Math.min(...pts.map((m) => m.y)) - pad,
      x1: Math.max(...pts.map((m) => m.x)) + pad,
      y1: Math.max(...pts.map((m) => m.y)) + pad,
    };
  };

  const groups = new Map<number, Placed[]>();
  for (const o of objects) if (o.g) groups.set(o.g, [...(groups.get(o.g) ?? []), o]);
  const glines = new Map<number, Drawing[]>();
  for (const d of lines) if (d.g) glines.set(d.g, [...(glines.get(d.g) ?? []), d]);
  for (const g of glines.keys()) if (!groups.has(g)) groups.set(g, []);

  const boxes: Box[] = [];
  let covered = 0;
  for (const [g, members] of groups) {
    const lns = glines.get(g) ?? [];
    const active =
      members.every((m) => selected.has(m.id)) && lns.every((d) => selected.has(d.id));
    if (active) covered += members.length + lns.length;
    const color = colors[g]
      ? colors[g]
      : members.length
      ? groupColor(members)
      : lns.every((d) => d.side === lns[0].side)
        ? sideInfo(lns[0].side).color
        : MIXED_COLOR;
    boxes.push({ ...box(`g${g}`, members, lns, active, color, g > 0 ? g : undefined), name: names[g] });
  }
  const sel = objects.filter((o) => selected.has(o.id));
  const sln = lines.filter((d) => selected.has(d.id));
  if (sel.length + sln.length && covered !== sel.length + sln.length)
    boxes.push(box("sel", sel, sln, true, GOLD));

  return boxes.map((b) => <FrameBox key={b.key} box={b} frames={frames} />);
}
