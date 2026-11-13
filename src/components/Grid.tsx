import { Polyline, Marker } from "react-leaflet";
import { divIcon } from "leaflet";
import type { LatLngExpression } from "leaflet";
import { toLatLng } from "../map/coords";
const STEP = 300;
const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
type Props = { width: number; height: number };
export default function Grid({ width, height }: Props) {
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
  const label = (text: string) =>
    divIcon({ className: "grid-label", html: text, iconSize: [24, 16] });

  return (
    <>
      <Polyline
        positions={lines}
        pathOptions={{ color: "#000", weight: 1, opacity: 0.45 }}
      />
      {Array.from({ length: cols }, (_, i) => (
        <Marker
          key={`c${i}`}
          position={toLatLng(i * STEP + STEP / 2, 0)}
          icon={label(ABC[i])}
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
