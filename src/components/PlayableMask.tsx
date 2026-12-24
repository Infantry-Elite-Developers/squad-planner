import { memo, useMemo } from "react";
import { Polygon } from "react-leaflet";
import type { PathOptions } from "leaflet";
import { fit } from "../map/border";
import { toLatLng } from "../map/coords";

const SHADE: PathOptions = { stroke: false, fillColor: "#08090c", fillOpacity: 0.72 };
const GLOW: PathOptions = { fill: false, color: "#ff2e2e", weight: 7, opacity: 0.28 };
const EDGE: PathOptions = { fill: false, color: "#ff2e2e", weight: 2, opacity: 0.95 };

type Props = {
  width: number;
  height: number;
  border?: [number, number][];
};

function PlayableMask({ width, height, border }: Props) {
  const hole = useMemo(
    () =>
      border && border.length >= 3
        ? fit(border, width, height).map(([x, y]) => toLatLng(x, y))
        : null,
    [border, width, height],
  );
  const mask = useMemo(() => {
    if (!hole) return null;
    return [
      [toLatLng(0, 0), toLatLng(width, 0), toLatLng(width, height), toLatLng(0, height)],
      hole,
    ];
  }, [width, height, hole]);
  if (!hole || !mask) return null;
  return (
    <>
      <Polygon positions={mask} interactive={false} pathOptions={SHADE} />
      <Polygon positions={hole} interactive={false} pathOptions={GLOW} />
      <Polygon positions={hole} interactive={false} pathOptions={EDGE} />
    </>
  );
}

export default memo(PlayableMask);
