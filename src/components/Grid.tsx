import { memo, useEffect, useMemo, useState } from "react";
import { Polyline, Marker, useMap } from "react-leaflet";
import { divIcon } from "leaflet";
import type { LatLngExpression, Renderer } from "leaflet";
import { fromLatLng, toLatLng } from "../map/coords";
import { GRID_STEP as STEP, colLabel } from "../map/grid";

type Props = {
  width: number;
  height: number;
  grid100?: boolean;
  grid33?: boolean;
  noClip?: boolean;
  renderer?: Renderer;
};

type ViewBox = { x0: number; y0: number; x1: number; y1: number; zoom: number };

function SubGrid({
  width,
  height,
  grid100,
  grid33,
  noClip,
  renderer,
}: {
  width: number;
  height: number;
  grid100: boolean;
  grid33: boolean;
  noClip?: boolean;
  renderer?: Renderer;
}) {
  const map = useMap();
  const [box, setBox] = useState<ViewBox>(() => ({
    x0: 0,
    y0: 0,
    x1: width,
    y1: height,
    zoom: map.getZoom(),
  }));

  useEffect(() => {
    const sync = () => {
      const b = map.getBounds().pad(0.6);
      const a = fromLatLng(b.getNorthWest());
      const d = fromLatLng(b.getSouthEast());
      setBox({
        x0: Math.max(0, Math.min(a.x, d.x)),
        x1: Math.min(width, Math.max(a.x, d.x)),
        y0: Math.max(0, Math.min(a.y, d.y)),
        y1: Math.min(height, Math.max(a.y, d.y)),
        zoom: map.getZoom(),
      });
    };
    sync();
    map.on("moveend zoomend viewreset resize", sync);
    return () => {
      map.off("moveend zoomend viewreset resize", sync);
    };
  }, [map, width, height]);

  const { lines100, lines33 } = useMemo(() => {
    const area = noClip ? { x0: 0, y0: 0, x1: width, y1: height } : box;
    const pxPer300 = STEP * 2 ** box.zoom;
    const lines100: LatLngExpression[][] = [];
    const lines33: LatLngExpression[][] = [];

    const fill = (out: LatLngExpression[][], step: number, skipEvery: number) => {
      if (area.x1 <= area.x0 || area.y1 <= area.y0) return;
      const i0 = Math.max(1, Math.ceil(area.x0 / step));
      const i1 = Math.min(Math.floor(width / step), Math.floor(area.x1 / step));
      for (let i = i0; i <= i1; i++) {
        if (i % skipEvery === 0) continue;
        const x = i * step;
        out.push([toLatLng(x, area.y0), toLatLng(x, area.y1)]);
      }
      const j0 = Math.max(1, Math.ceil(area.y0 / step));
      const j1 = Math.min(Math.floor(height / step), Math.floor(area.y1 / step));
      for (let j = j0; j <= j1; j++) {
        if (j % skipEvery === 0) continue;
        const y = j * step;
        out.push([toLatLng(area.x0, y), toLatLng(area.x1, y)]);
      }
    };

    if (grid100 && pxPer300 >= 84) fill(lines100, STEP / 3, 3);
    if (grid33 && pxPer300 >= 220) fill(lines33, STEP / 9, grid100 ? 3 : 9);

    return { lines100, lines33 };
  }, [box, width, height, grid100, grid33, noClip]);

  return (
    <>
      {lines100.length > 0 && (
        <Polyline
          positions={lines100}
          noClip={noClip}
          renderer={renderer}
          pathOptions={{ color: "#000", weight: 1.1, opacity: 0.38 }}
          interactive={false}
        />
      )}
      {lines33.length > 0 && (
        <Polyline
          positions={lines33}
          noClip={noClip}
          renderer={renderer}
          pathOptions={{ color: "#fff", weight: 1, opacity: 0.24 }}
          interactive={false}
        />
      )}
    </>
  );
}

function Grid({ width, height, grid100, grid33, noClip, renderer }: Props) {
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
      {(grid100 || grid33) && (
        <SubGrid
          width={width}
          height={height}
          grid100={Boolean(grid100)}
          grid33={Boolean(grid33)}
          noClip={noClip}
          renderer={renderer}
        />
      )}
      <Polyline
        positions={lines}
        noClip={noClip}
        renderer={renderer}
        pathOptions={{ color: "#000", weight: 1.4, opacity: 0.5 }}
        interactive={false}
      />
      {Array.from({ length: cols }, (_, i) => (
        <Marker
          key={`c${i}`}
          position={toLatLng(i * STEP + STEP / 2, 0)}
          icon={label(colLabel(i))}
          interactive={false}
          pane="markerPane"
        />
      ))}
      {Array.from({ length: rows }, (_, j) => (
        <Marker
          key={`r${j}`}
          position={toLatLng(0, j * STEP + STEP / 2)}
          icon={label(String(j + 1))}
          interactive={false}
          pane="markerPane"
        />
      ))}
    </>
  );
}

export default memo(Grid);
