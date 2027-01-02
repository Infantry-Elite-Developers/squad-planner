import { useEffect, useState } from "react";
import { Rectangle, useMap } from "react-leaflet";
import { latLngBounds } from "leaflet";
import { suppressNextClick } from "../dom";
import { fromLatLng, toLatLng, type Point } from "../map/coords";
import type { Drawing } from "../drawings";
import type { Placed } from "../objects";
import type { ToolId } from "../tools";
import { withMod } from "../typing";

type Props = {
  tool: ToolId;
  objects: Placed[];
  lines: Drawing[];
  onSelect: (ids: string[], add: boolean) => void;
};

export default function BoxSelect({ tool, objects, lines, onSelect }: Props) {
  const map = useMap();
  const [box, setBox] = useState<[Point, Point] | null>(null);

  useEffect(() => {
    if (tool !== "pan" && tool !== "select") return;
    const el = map.getContainer();
    if (tool === "select") map.dragging.disable();
    const down = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0 || (tool === "pan" && !withMod(e))) return;
      if (
        (e.target as Element).closest(
          ".leaflet-marker-icon, .leaflet-control, .leaflet-interactive, button, input",
        )
      )
        return;
      e.stopPropagation();
      e.preventDefault();
      const add = tool === "select" && withMod(e);
      const a = fromLatLng(map.mouseEventToLatLng(e));
      let b = a;
      const move = (ev: PointerEvent) => {
        b = fromLatLng(map.mouseEventToLatLng(ev));
        setBox([a, b]);
      };
      const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", up);
        setBox(null);
        suppressNextClick();
        const [x0, x1] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
        const [y0, y1] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
        const inBox = (p: Point) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;
        const ids = [
          ...objects.filter(inBox).map((o) => o.id),
          ...lines.filter((d) => d.pts.every(inBox)).map((d) => d.id),
        ];
        onSelect(ids, add);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
    };
    el.addEventListener("pointerdown", down, true);
    return () => {
      el.removeEventListener("pointerdown", down, true);
      map.dragging.enable();
    };
  }, [map, tool, objects, lines, onSelect]);

  if (!box) return null;
  return (
    <Rectangle
      bounds={latLngBounds(toLatLng(box[0].x, box[0].y), toLatLng(box[1].x, box[1].y))}
      interactive={false}
      pathOptions={{ color: "#d4a73a", weight: 1, dashArray: "4 4", fillOpacity: 0.08 }}
    />
  );
}
