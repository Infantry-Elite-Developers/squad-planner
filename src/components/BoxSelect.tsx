import { useEffect, useState } from "react";
import { Rectangle, useMap } from "react-leaflet";
import { latLngBounds } from "leaflet";
import { suppressNextClick } from "../dom";
import { fromLatLng, toLatLng, type Point } from "../map/coords";
import type { Placed } from "../objects";
import type { ToolId } from "../tools";

type Props = {
  tool: ToolId;
  objects: Placed[];
  onSelect: (ids: string[], add: boolean) => void;
};

export default function BoxSelect({ tool, objects, onSelect }: Props) {
  const map = useMap();
  const [box, setBox] = useState<[Point, Point] | null>(null);

  useEffect(() => {
    if (tool !== "pan" && tool !== "select") return;
    const el = map.getContainer();
    const down = (e: MouseEvent) => {
      if (e.button !== 0 || (tool === "pan" && !e.ctrlKey)) return;
      if ((e.target as Element).closest(".leaflet-marker-icon, .leaflet-control"))
        return;
      e.stopPropagation();
      e.preventDefault();
      const add = tool === "select" && e.ctrlKey;
      const a = fromLatLng(map.mouseEventToLatLng(e));
      let b = a;
      const move = (ev: MouseEvent) => {
        b = fromLatLng(map.mouseEventToLatLng(ev));
        setBox([a, b]);
      };
      const up = () => {
        window.removeEventListener("mousemove", move);
        window.removeEventListener("mouseup", up);
        setBox(null);
        suppressNextClick();
        const [x0, x1] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
        const [y0, y1] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
        const ids = objects
          .filter((o) => o.x >= x0 && o.x <= x1 && o.y >= y0 && o.y <= y1)
          .map((o) => o.id);
        onSelect(ids, add);
      };
      window.addEventListener("mousemove", move);
      window.addEventListener("mouseup", up);
    };
    el.addEventListener("mousedown", down, true);
    return () => el.removeEventListener("mousedown", down, true);
  }, [map, tool, objects, onSelect]);

  if (!box) return null;
  return (
    <Rectangle
      bounds={latLngBounds(
        toLatLng(box[0].x, box[0].y),
        toLatLng(box[1].x, box[1].y),
      )}
      interactive={false}
      pathOptions={{ color: "#d4a73a", weight: 1, dashArray: "4 4", fillOpacity: 0.08 }}
    />
  );
}
