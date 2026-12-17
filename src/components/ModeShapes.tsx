import { Fragment, useCallback, useEffect, useMemo } from "react";
import { CircleMarker, Marker, Polygon, useMap, useMapEvents } from "react-leaflet";
import { divIcon, type LatLngExpression } from "leaflet";
import type { CacheArea, Layer } from "../data/types";
import { tr } from "../i18n";
import { fromLatLng, toLatLng, type Point } from "../map/coords";

const OURS = "#1e9ce6";
const THEIRS = "#e3343b";
const NOBODY = "#c9ced6";
const CACHE = "#f5a524";

const hexIcon = (n: number) =>
  divIcon({ className: "hexnum", html: `<span>${n}</span>`, iconSize: [24, 24] });

type HexProps = {
  hex: NonNullable<Layer["hex"]>;
  us: 0 | 1 | null;
  own?: Record<string, number>;
  onHex?: (n: number) => void;
};

export function Hexes({ hex, us, own, onHex }: HexProps) {
  const rings = useMemo(
    () =>
      hex.cells.map(([x, y]) =>
        Array.from({ length: 6 }, (_, k) =>
          toLatLng(
            x + hex.r * Math.cos((k * Math.PI) / 3),
            y + hex.r * Math.sin((k * Math.PI) / 3),
          ),
        ),
      ),
    [hex],
  );
  const icons = useMemo(() => hex.cells.map((c) => hexIcon(c[3])), [hex]);
  const groups = useMemo(() => {
    const out: LatLngExpression[][][][] = [[], [], []];
    hex.cells.forEach((c, i) => out[own?.[c[3]] ?? c[2]]?.push([rings[i]]));
    return out;
  }, [hex, rings, own]);
  const at = useCallback(
    (p: Point) => {
      const h = (hex.r * Math.sqrt(3)) / 2;
      return hex.cells.find(([x, y]) => {
        const dy = Math.abs(p.y - y);
        return dy <= h && Math.sqrt(3) * Math.abs(p.x - x) + dy <= 2 * h;
      })?.[3];
    },
    [hex],
  );
  const map = useMap();
  useMapEvents({
    click(e) {
      const n = at(fromLatLng(e.latlng));
      if (onHex && n !== undefined) onHex(n);
    },
  });
  useEffect(() => {
    if (!onHex) return;
    const el = map.getContainer();
    const stop = (e: MouseEvent) => {
      if (at(fromLatLng(map.mouseEventToLatLng(e))) !== undefined) e.stopPropagation();
    };
    el.addEventListener("dblclick", stop, true);
    return () => el.removeEventListener("dblclick", stop, true);
  }, [map, onHex, at]);
  const side = us ?? 0;
  return (
    <>
      {groups.map((cells, team) => {
        if (!cells.length) return null;
        const color = !team ? NOBODY : team - 1 === side ? OURS : THEIRS;
        return (
          <Polygon
            key={team}
            positions={cells}
            interactive={false}
            pathOptions={{
              color,
              weight: team ? 2 : 1.5,
              opacity: team ? 0.95 : 0.6,
              fillColor: color,
              fillOpacity: team ? 0.45 : 0.14,
            }}
          />
        );
      })}
      {hex.cells.map((c, i) => (
        <Marker
          key={c[3]}
          position={toLatLng(c[0], c[1])}
          icon={icons[i]}
          eventHandlers={{ click: () => onHex?.(c[3]) }}
        />
      ))}
    </>
  );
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
