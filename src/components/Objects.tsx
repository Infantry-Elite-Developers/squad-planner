import { Fragment } from "react";
import { Circle, Marker, Tooltip } from "react-leaflet";
import { icon, type Icon } from "leaflet";
import { fromLatLng, toLatLng, type Point } from "../map/coords";
import { iconUrl, objectInfo, sideInfo, type Placed } from "../objects";
import type { ToolId } from "../tools";

const FOB_RADIUS = 150;
const ICON_SIZE = 28;

const icons = new Map<string, Icon>();
const getIcon = (url: string) => {
  if (!icons.has(url)) {
    icons.set(url, icon({ iconUrl: url, iconSize: [ICON_SIZE, ICON_SIZE] }));
  }
  return icons.get(url)!;
};

type Props = {
  objects: Placed[];
  tool: ToolId;
  onMove: (id: string, p: Point) => void;
  onRemove: (id: string) => void;
};

export default function Objects({ objects, tool, onMove, onRemove }: Props) {
  return objects.map((o) => {
    const pos = toLatLng(o.x, o.y);
    return (
      <Fragment key={o.id}>
        {o.type === "deployable_fob" && (
          <Circle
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
          icon={getIcon(iconUrl(o.type, o.side))}
          draggable={tool === "pan"}
          eventHandlers={{
            dragend: (e) => onMove(o.id, fromLatLng(e.target.getLatLng())),
            click: () => {
              if (tool === "eraser") onRemove(o.id);
            },
          }}
        >
          <Tooltip direction="top" offset={[0, -ICON_SIZE / 2]}>
            {objectInfo(o.type).name}
          </Tooltip>
        </Marker>
      </Fragment>
    );
  });
}
