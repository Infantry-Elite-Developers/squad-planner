import { useEffect, useRef, useState, type RefObject } from "react";
import { Marker, Polygon, useMap, useMapEvents } from "react-leaflet";
import {
  divIcon,
  type DivIcon,
  type Marker as LeafletMarker,
  type Polygon as LeafletPolygon,
} from "leaflet";
import type { Drawing } from "../drawings";
import { fit, frameLls, type Frame, type Spot } from "../frames";
import { toLatLng, type Point } from "../map/coords";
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
  c: Point[];
  top: Point;
  pts: Spot[];
  pad: number;
};

type FramesRef = RefObject<Map<string, Frame>>;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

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
  const rect = useRef<LeafletPolygon>(null);
  const label = useRef<LeafletMarker>(null);
  const { key, c, top, pts, pad } = box;

  useEffect(() => {
    if (!rect.current) return;
    const reg = frames.current;
    reg.set(key, { rect: rect.current, label: label.current, pts, pad });
    return () => {
      reg.delete(key);
    };
  }, [frames, key, pts, pad]);

  return (
    <>
      <Polygon
        ref={rect}
        positions={frameLls(c)}
        interactive={false}
        pathOptions={{
          color: box.color,
          weight: box.active ? 2.5 : 1.5,
          opacity: box.active ? 1 : 0.9,
          dashArray: box.active ? undefined : "6 4",
          fill: false,
        }}
      />
      {box.num !== undefined && (
        <Marker
          ref={label}
          position={toLatLng(top.x, top.y)}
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
    const pts: Spot[] = members.length
      ? members.map(({ id, x, y }) => ({ id, x, y }))
      : lns.flatMap((d) => d.pts.map((p) => ({ id: d.id, ...p })));
    return {
      key,
      num,
      active,
      color,
      ids: members.map((m) => m.id),
      pts,
      pad,
      ...fit(pts, pad),
    };
  };

  const groups = new Map<number, Placed[]>();
  for (const o of objects) if (o.g) groups.set(o.g, [...(groups.get(o.g) ?? []), o]);
  const glines = new Map<number, Drawing[]>();
  for (const d of lines) if (d.g) glines.set(d.g, [...(glines.get(d.g) ?? []), d]);
  for (const g of glines.keys()) if (!groups.has(g)) groups.set(g, []);

  const boxes: Box[] = [];
  for (const [g, members] of groups) {
    const lns = glines.get(g) ?? [];
    const active = members.every((m) => selected.has(m.id)) && lns.every((d) => selected.has(d.id));
    const color = colors[g]
      ? colors[g]
      : members.length
        ? groupColor(members)
        : lns.every((d) => d.side === lns[0].side)
          ? sideInfo(lns[0].side).color
          : MIXED_COLOR;
    boxes.push({
      ...box(`g${g}`, members, lns, active, color, g > 0 ? g : undefined),
      name: names[g],
    });
  }
  const full = new Set(
    [...groups].filter(([g]) => boxes.some((b) => b.key === `g${g}` && b.active)).map(([g]) => g),
  );
  for (const o of objects)
    if (selected.has(o.id) && !(o.g && full.has(o.g)))
      boxes.push(box(`s${o.id}`, [o], [], true, GOLD));

  return boxes.map((b) => <FrameBox key={b.key} box={b} frames={frames} />);
}
