import { memo, useEffect, useMemo, useRef } from "react";
import { Polyline, Marker, useMap } from "react-leaflet";
import { divIcon } from "leaflet";
import type { LatLngExpression } from "leaflet";
import { fromLatLng, toLatLng } from "../map/coords";
import { GRID_STEP as STEP, colLabel } from "../map/grid";

type Props = {
  width: number;
  height: number;
  grid100?: boolean;
  grid33?: boolean;
};

function SubGrid({
  width,
  height,
  grid100,
  grid33,
}: {
  width: number;
  height: number;
  grid100: boolean;
  grid33: boolean;
}) {
  const map = useMap();
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const pane = map.getPane("overlayPane");
    if (!pane) return;
    const c = document.createElement("canvas");
    c.style.cssText =
      "position:absolute;left:0;top:0;pointer-events:none;z-index:200";
    pane.appendChild(c);
    ref.current = c;

    const draw = () => {
      const sz = map.getSize();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (c.width !== sz.x * dpr || c.height !== sz.y * dpr) {
        c.width = sz.x * dpr;
        c.height = sz.y * dpr;
        c.style.width = `${sz.x}px`;
        c.style.height = `${sz.y}px`;
      }
      const tl = map.containerPointToLayerPoint([0, 0]);
      c.style.transform = `translate3d(${tl.x}px,${tl.y}px,0)`;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, sz.x, sz.y);

      const b = map.getBounds();
      const a = fromLatLng(b.getNorthWest());
      const d = fromLatLng(b.getSouthEast());
      const x0 = Math.max(0, Math.min(a.x, d.x));
      const x1 = Math.min(width, Math.max(a.x, d.x));
      const y0 = Math.max(0, Math.min(a.y, d.y));
      const y1 = Math.min(height, Math.max(a.y, d.y));
      if (x1 <= x0 || y1 <= y0) return;

      const pxPer300 = STEP * 2 ** map.getZoom();
      const p0 = map.latLngToContainerPoint(toLatLng(x0, y0));
      const p1 = map.latLngToContainerPoint(toLatLng(x1, y1));
      const left = Math.min(p0.x, p1.x);
      const right = Math.max(p0.x, p1.x);
      const top = Math.min(p0.y, p1.y);
      const bottom = Math.max(p0.y, p1.y);

      const renderLevel = (step: number, skipEvery: number, style: string) => {
        ctx.beginPath();
        ctx.strokeStyle = style;
        ctx.lineWidth = 1;
        const i0 = Math.ceil(x0 / step);
        const i1 = Math.floor(x1 / step);
        for (let i = i0; i <= i1; i++) {
          if (i % skipEvery === 0) continue;
          const px =
            Math.round(map.latLngToContainerPoint(toLatLng(i * step, 0)).x) +
            0.5;
          ctx.moveTo(px, top);
          ctx.lineTo(px, bottom);
        }
        const j0 = Math.ceil(y0 / step);
        const j1 = Math.floor(y1 / step);
        for (let j = j0; j <= j1; j++) {
          if (j % skipEvery === 0) continue;
          const py =
            Math.round(map.latLngToContainerPoint(toLatLng(0, j * step)).y) +
            0.5;
          ctx.moveTo(left, py);
          ctx.lineTo(right, py);
        }
        ctx.stroke();
      };

      if (grid100 && pxPer300 >= 54) {
        renderLevel(STEP / 3, 3, "rgba(0, 0, 0, 0.28)");
      }
      if (grid33 && pxPer300 >= 162) {
        renderLevel(STEP / 9, grid100 ? 3 : 9, "rgba(255, 255, 255, 0.26)");
      }
    };

    draw();
    map.on("move zoom viewreset resize", draw);
    return () => {
      map.off("move zoom viewreset resize", draw);
      c.remove();
      ref.current = null;
    };
  }, [map, width, height, grid100, grid33]);

  return null;
}

function Grid({ width, height, grid100, grid33 }: Props) {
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
        />
      )}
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
