import { useMemo } from "react";
import { Polygon } from "react-leaflet";
import { toLatLng } from "../map/coords";

type Props = {
  width: number;
  height: number;
  border?: [number, number][];
};

export default function PlayableMask({ width, height, border }: Props) {
  const hole = useMemo(
    () =>
      border && border.length >= 3
        ? border.map(([x, y]) => toLatLng(x, y))
        : null,
    [border],
  );
  const mask = useMemo(() => {
    if (!hole) return null;
    return [
      [
        toLatLng(0, 0),
        toLatLng(width, 0),
        toLatLng(width, height),
        toLatLng(0, height),
      ],
      hole,
    ];
  }, [width, height, hole]);
  if (!hole || !mask) return null;
  return (
    <>
      <Polygon
        positions={mask}
        interactive={false}
        pathOptions={{
          stroke: false,
          fillColor: "#08090c",
          fillOpacity: 0.72,
        }}
      />
      <Polygon
        positions={hole}
        interactive={false}
        pathOptions={{
          fill: false,
          color: "#ff2e2e",
          weight: 7,
          opacity: 0.28,
        }}
      />
      <Polygon
        positions={hole}
        interactive={false}
        pathOptions={{
          fill: false,
          color: "#ff2e2e",
          weight: 2,
          opacity: 0.95,
        }}
      />
    </>
  );
}
