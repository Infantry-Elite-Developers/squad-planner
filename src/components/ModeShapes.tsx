import { Fragment, useMemo } from "react";
import { CircleMarker, Marker, Polygon } from "react-leaflet";
import { divIcon, type LatLngExpression } from "leaflet";
import type { CacheArea, Layer } from "../data/types";
import { tr } from "../i18n";
import { toLatLng } from "../map/coords";

const OURS = "#1e9ce6";
const THEIRS = "#e3343b";
const NOBODY = "#c9ced6";
const CACHE = "#f5a524";

export function Hexes({ hex, us }: { hex: NonNullable<Layer["hex"]>; us: 0 | 1 | null }) {
  const groups = useMemo(() => {
    const out: LatLngExpression[][][][] = [[], [], []];
    for (const [x, y, team] of hex.cells) {
      const ring = Array.from({ length: 6 }, (_, k) =>
        toLatLng(x + hex.r * Math.cos((k * Math.PI) / 3), y + hex.r * Math.sin((k * Math.PI) / 3)),
      );
      out[team]?.push([ring]);
    }
    return out;
  }, [hex]);
  const side = us ?? 0;
  return groups.map((cells, team) => {
    if (!cells.length) return null;
    const color = !team ? NOBODY : team - 1 === side ? OURS : THEIRS;
    return (
      <Polygon
        key={team}
        positions={cells}
        interactive={false}
        pathOptions={{
          color,
          weight: 1,
          opacity: 0.7,
          fillColor: color,
          fillOpacity: team ? 0.16 : 0.05,
        }}
      />
    );
  });
}

const phaseIcon = (n: number, name: string) =>
  divIcon({
    className: "flag-icon",
    html: `<div class="flag fixed cache"><span class="num">${n}</span><span class="nm">${name}</span></div>`,
    iconSize: [26, 26],
  });

const middle = (area: [number, number][]) =>
  toLatLng(
    area.reduce((s, p) => s + p[0], 0) / area.length,
    area.reduce((s, p) => s + p[1], 0) / area.length,
  );

export function Caches({ phases }: { phases: CacheArea[][] }) {
  return phases.flatMap((phase, i) =>
    phase.map((o, j) => (
      <Fragment key={`${i}-${j}`}>
        <Polygon
          positions={o.area.map(([x, y]) => toLatLng(x, y))}
          interactive={false}
          pathOptions={{
            color: CACHE,
            weight: 2,
            opacity: 0.85,
            dashArray: "6 6",
            fillColor: CACHE,
            fillOpacity: 0.08,
          }}
        />
        {o.spots.map(([x, y], k) => (
          <CircleMarker
            key={k}
            center={toLatLng(x, y)}
            radius={2.5}
            interactive={false}
            pathOptions={{ stroke: false, fillColor: CACHE, fillOpacity: 0.9 }}
          />
        ))}
        <Marker
          position={middle(o.area)}
          interactive={false}
          icon={phaseIcon(
            i + 1,
            o.caches > 1 ? tr("Тайников: {n}", { n: o.caches }) : tr("Тайник"),
          )}
        />
      </Fragment>
    )),
  );
}
