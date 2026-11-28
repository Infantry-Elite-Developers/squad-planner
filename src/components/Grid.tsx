import { memo, useMemo } from "react";
import { Polyline, Marker } from "react-leaflet";
import { divIcon } from "leaflet";
import type { LatLngExpression } from "leaflet";
import { toLatLng } from "../map/coords";
import { GRID_STEP as STEP, colLabel } from "../map/grid";
type Props = { width: number; height: number };
function Grid({ width, height }: Props) {
  const { cols, rows, lines } = useMemo(() => {
    const cols = Math.ceil(width / STEP);
    const rows = Math.ceil(height / STEP);
    const lines: LatLngExpression[][] = [];
    for (let i = 0; i <= cols; ++i) {
      const x = Math.min(i * STEP, width);
      lines.push([toLatLng(x, 0), toLatLng(x, height)]);
    }
    for (let j = 0; j <= rows; ++j) {
      const y = Math.min(j * STEP, height);
      lines.push([toLatLng(0, y), toLatLng(width, y)]);
    }
    return { cols, rows, lines };
  }, [width, height]);
  const label = (text: string) =>
    divIcon({ className: "grid-label", html: text, iconSize: [24, 16] });

  return (
    <>
      <Polyline
        positions={lines}
        pathOptions={{ color: "#000", weight: 1.4, opacity: 0.5 }}
      />
      {Array.from({ length: cols }, (_, i) => (
        <Marker
          key={`c${i}`}
          position={toLatLng(i * STEP + STEP / 2, 0)}
          icon={label(colLabel(i))}
          interactive={false}
        />
      ))}
      {Array.from({ length: rows }, (_, j) => (
        <Marker
          key={`r${j}`}
          position={toLatLng(0, j * STEP + STEP / 2)}
          icon={label(String(j + 1))}
          interactive={false}
        />
      ))}
    </>
  );
}

export default memo(Grid);
